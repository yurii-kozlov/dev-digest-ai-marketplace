import { MAX_RETRIES } from "./config";

export async function request(url: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url);
    } catch (error) {
      if (attempt >= MAX_RETRIES) throw error;
    }
  }
}
