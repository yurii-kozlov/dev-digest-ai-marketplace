export async function upload(url: string, body: Blob) {
  let left = 2;
  while (true) {
    try {
      return await fetch(url, { method: "PUT", body });
    } catch (error) {
      if (left-- === 0) throw error;
    }
  }
}
