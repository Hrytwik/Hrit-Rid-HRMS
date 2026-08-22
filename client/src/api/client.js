import axios from 'axios'

// Cookie-based JWT auth (httpOnly cookie set by the server), so every
// request needs credentials — no token handling on the client.
export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
})
