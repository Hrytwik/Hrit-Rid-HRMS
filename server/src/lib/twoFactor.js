import { authenticator } from 'otplib'
import QRCode from 'qrcode'

authenticator.options = { window: 1 } // allow the previous/next 30s code too, for clock drift

export function generateSecret() {
  return authenticator.generateSecret()
}

export function verifyCode(secret, code) {
  try {
    return authenticator.check(code, secret)
  } catch {
    return false
  }
}

export async function generateQrCode(secret, email) {
  const otpauthUrl = authenticator.keyuri(email, 'Dayflow', secret)
  return QRCode.toDataURL(otpauthUrl)
}
