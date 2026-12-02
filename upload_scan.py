from urllib.parse import quote

from fastapi import HTTPException
from auxilary import require_env
import requests
import logging
from psycopg.types.json import Jsonb
import nibabel as nib
import numpy as np
from scipy.ndimage import gaussian_filter
import gzip
from io import BytesIO
from time import perf_counter

LOG = logging.getLogger("image_upload")

base_url = require_env("XNAT_URL").rstrip("/")
username = require_env("XNAT_USERNAME")
password = require_env("XNAT_PASSWORD")

def get_next_scan_id(project, subject, experiment, session):
    url = (
        f"{base_url}/data/projects/{quote(project, safe='')}"
        f"/subjects/{quote(subject, safe='')}"
        f"/experiments/{quote(experiment, safe='')}/scans"
    )

    response = session.get(
        url,
        params={"format": "json"},
        timeout=(30, 300)
    )
    response.raise_for_status()

    scans = response.json()["ResultSet"]["Result"]

    existing_ids = {
        int(scan["ID"])
        for scan in scans
        if str(scan["ID"]).isdigit()
    }

    return str(max(existing_ids, default=0) + 1)

def get_nifti_extension(filename):
    filename = filename.lower()

    if filename.endswith(".nii.gz"):
        return ".nii.gz"

    if filename.endswith(".nii"):
        return ".nii"

    raise ValueError("Only NIfTI files are supported")


def generate_preview(
    image_file,
    scan_url,
    scan_id,
    extension,
    session,
    factor: int = 3
):
    start = perf_counter()

    LOG.info("Preview generation started", flush=True)

    filename = f"volume-{scan_id}-preview.nii.gz"

    image_file.file.seek(0)

    if extension == ".nii.gz":
        with gzip.GzipFile(
            fileobj=image_file.file,
            mode="rb"
        ) as source:
            raw_data = source.read()
    else:
        raw_data = image_file.file.read()

    image_file.file.seek(0)

    image = nib.Nifti1Image.from_bytes(raw_data)

    affine = image.affine.copy()
    units = image.header.get_xyzt_units()

    data = image.get_fdata(
        dtype=np.float32,
        caching="unchanged"
    ).copy() 

    del raw_data
    del image

    if data.ndim != 3:
        raise ValueError("Expected a 3D NIfTI volume")

    gaussian_filter(
        data,
        sigma=(factor - 1) / 2,
        output=data
    )

    preview = data[
        ::factor,
        ::factor,
        ::factor
    ].copy()

    del data

    if (
        np.isfinite(preview).all()
        and preview.min() >= -32768
        and preview.max() <= 32767
    ):
        preview = np.rint(preview).astype(np.int16)

    affine[:3, :3] *= factor

    preview_image = nib.Nifti1Image(
        preview,
        affine
    )

    preview_image.header.set_xyzt_units(*units)

    with BytesIO() as buffer:

        with gzip.GzipFile(
            fileobj=buffer,
            mode="wb",
            compresslevel=3
        ) as compressed:

            compressed.write(preview_image.to_bytes())

        preview_size = buffer.tell()

        buffer.seek(0)

        LOG.info(
            f"Preview size: {preview_size / 1e6:.2f} MB",
            flush=True
        )

        file_url = (
            f"{scan_url}/resources/NIFTI_PREVIEW/files/"
            f"{quote(filename, safe='')}"
        )

        response = session.put(
            file_url,
            data=buffer,
            headers={
                "Content-Type": "application/octet-stream"
            },
            timeout=(30, 300)
        )

        response.raise_for_status()

    LOG.info(
        f"Total preview generation and upload: "
        f"{perf_counter() - start:.3f}s",
        flush=True
    )

    return filename


def upload_scan(conn, image_file, project, project_id, user_id,
                subject, experiment, proxy=None):
    start = perf_counter()
    LOG.info("Scan upload started")
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("""
                SELECT 1
                FROM project
                WHERE id = %s AND user_id = %s
            """, (project_id, user_id))

            if cur.fetchone() is None:
                raise HTTPException(
                    status_code=404,
                    detail="Project not found"
    )
    with requests.Session() as session:
        session.auth = (username, password)

        if proxy:
            session.proxies.update({
                "http": proxy,
                "https": proxy
            })

        extension = get_nifti_extension(image_file.filename)

        scan_id = get_next_scan_id(project, subject, experiment, session)

        scan_url = (
            f"{base_url}/data/projects/{quote(project, safe='')}"
            f"/subjects/{quote(subject, safe='')}"
            f"/experiments/{quote(experiment, safe='')}"
            f"/scans/{scan_id}"
        )

        response = session.put(
            scan_url,
            params={"xsiType": "xnat:ctScanData"},
            timeout=(30, 300)
        )
        response.raise_for_status()

        filename = f"volume-{scan_id}{extension}"

        file_url = (
            f"{scan_url}/resources/NIFTI/files/"
            f"{quote(filename, safe='')}"
        )

        image_file.file.seek(0)

        response = session.put(
            file_url,
            data=image_file.file,
            headers={"Content-Type": "application/octet-stream"},
            timeout=(30, 300)
        )
        response.raise_for_status()

        image_id = store_image_in_db(conn, project_id, project,
            subject, experiment, scan_id, filename, "NIFTI")

        LOG.info(f"Scan upload finished, time elapsed: {perf_counter() - start}")

        try:
            generate_preview(
                image_file,
                scan_url,
                scan_id,
                extension,
                session
            )

        except Exception:
            LOG.exception(
                "Failed to generate preview for image %s",
                image_id
            )

        LOG.info(
            "Uploaded %s to XNAT scan %s; database image ID: %d",
            filename, scan_id, image_id)

        return {
            "image_id": image_id,
            "scan_id": scan_id,
            "resource": "NIFTI",
            "filename": filename
        }

def store_image_in_db(
    conn,
    project_id,
    project,
    subject,
    experiment,
    scan,
    filename,
    resource,
):
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO medical_image (
                    project_id,
                    xnat_project_id,
                    xnat_subject_id,
                    xnat_experiment_id,
                    xnat_scan_id,
                    xnat_resource_label,
                    xnat_file_name,
                    modality,
                    image_format,
                    metadata
                )
                VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s
                )
                RETURNING id;
            """, (
                project_id,
                project,
                subject,
                experiment,
                str(scan),
                resource,
                filename,
                "CT",
                "NIFTI",
                Jsonb({})
            ))

            return cur.fetchone()[0]
