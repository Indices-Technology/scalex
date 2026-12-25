import { describe, it, expect } from 'vitest'
import { igImage, isTokenError } from '../meta'

describe('Instagram images and token errors', () => {
  it('pads a Cloudinary photo to 4:5 JPEG, replacing earlier transforms', () => {
    const want = 'https://res.cloudinary.com/x/image/upload/c_pad,ar_4:5,b_auto,w_1080,f_jpg,q_auto:good/v17/shop/gown.png'
    expect(igImage('https://res.cloudinary.com/x/image/upload/f_jpg,w_768/v17/shop/gown.png')).toBe(want)
    expect(igImage('https://res.cloudinary.com/x/image/upload/v17/shop/gown.png')).toBe(want)
    expect(igImage('https://cdn.test/a.jpg')).toBe('https://cdn.test/a.jpg')
  })

  it('knows when Meta wants the person to reconnect', () => {
    expect(isTokenError('Facebook: Error validating access token: Session has expired on Friday')).toBe(true)
    expect(isTokenError('Instagram: The media is not ready for publishing')).toBe(false)
  })
})
