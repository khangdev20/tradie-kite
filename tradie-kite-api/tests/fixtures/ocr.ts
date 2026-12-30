import sharp from 'sharp'

/** Synthetic pixels only. No metadata, real card, handwriting or customer data. */
export function cardAndSignatureImage() {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="340" height="110">
    <rect width="340" height="110" fill="white"/>
    <text x="10" y="26" font-size="16">TEST CARD 0000 0000 0000 0000</text>
    <text x="10" y="54" font-size="14">Sample signature</text>
    <path d="M10 95 Q36 42 34 88 T65 71 L50 92 Q90 60 75 92 L130 75" fill="none" stroke="black" stroke-width="2"/>
  </svg>`)).png().toBuffer()
}
