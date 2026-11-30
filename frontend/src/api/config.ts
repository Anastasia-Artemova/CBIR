export const apiConfig = {
  // Address of the radiomics backend 
  backendUrl: (import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:8000').replace(/\/+$/, ''),
}
