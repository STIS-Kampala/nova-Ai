/** Where FastAPI runs. Hosts such as Render give a bare "name:port", so http:// is added. */
export function backendUrl(): string {
  const address = process.env.BACKEND_URL || "http://localhost:8000";
  return address.includes("://") ? address : `http://${address}`;
}
