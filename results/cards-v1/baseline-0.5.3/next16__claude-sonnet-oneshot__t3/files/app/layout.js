export const metadata = {
  title: 'oneshot-next16',
  description: 'Minimal Next.js App Router app',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
