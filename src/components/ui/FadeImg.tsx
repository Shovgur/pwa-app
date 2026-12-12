import { useRef, useState, useEffect, type CSSProperties } from 'react'

interface FadeImgProps {
  src: string
  alt: string
  className?: string
  style?: CSSProperties
  onError?: () => void
  loading?: 'eager' | 'lazy'
}

const isAnimatedGif = (src: string) => /\.gif(\?|$)/i.test(src)

/**
 * Image that always fades in smoothly — handles both fresh loads and cached images.
 * Animated GIFs are frozen to their first frame via canvas, so every pool photo
 * behaves the same way regardless of how the source file itself is animated
 * (partner GIFs cycle through internal frames at inconsistent speeds).
 */
export function FadeImg({ src, alt, className, style, onError, loading = 'lazy' }: FadeImgProps) {
  const imgRef = useRef<HTMLImageElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [frozen, setFrozen] = useState(false)
  const gif = isAnimatedGif(src)
  const [lastSrc, setLastSrc] = useState(src)
  if (lastSrc !== src) {
    setLastSrc(src)
    setVisible(false)
    setFrozen(false)
  }

  useEffect(() => {
    if (!gif) {
      const img = imgRef.current
      if (img && img.complete && img.naturalWidth > 0) {
        requestAnimationFrame(() => setVisible(true))
      }
      return
    }

    return undefined
  }, [src, gif])

  const commonStyle: CSSProperties = {
    ...style,
    opacity: visible ? 1 : 0,
    transition: 'opacity 0.2s ease',
  }

  if (gif) {
    return (
      <>
        <canvas
          ref={canvasRef}
          className={className}
          style={{ ...commonStyle, display: frozen ? 'block' : 'none' }}
        />
        <img
          ref={imgRef}
          className={className}
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          style={{ ...commonStyle, display: frozen ? 'none' : 'block' }}
          onLoad={(event) => {
            setVisible(true)
            const canvas = canvasRef.current
            const img = event.currentTarget
            if (!canvas || !img.naturalWidth) return
            canvas.width = img.naturalWidth
            canvas.height = img.naturalHeight
            try {
              canvas.getContext('2d')?.drawImage(img, 0, 0)
              setFrozen(true)
            } catch {
              setFrozen(false)
            }
          }}
          onError={() => {
            if (imgRef.current) imgRef.current.style.display = 'none'
            onError?.()
          }}
        />
      </>
    )
  }

  return (
    <img
      ref={imgRef}
      className={className}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      style={commonStyle}
      onLoad={() => setVisible(true)}
      onError={() => {
        if (imgRef.current) imgRef.current.style.display = 'none'
        onError?.()
      }}
    />
  )
}
