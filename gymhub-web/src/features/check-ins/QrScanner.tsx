import { useEffect, useRef } from 'react'
import { ScanLine } from 'lucide-react'

export function QrScanner({ active, onScan, onError }: {
  active: boolean
  onScan: (token: string) => void
  onError: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current
    if (!active || !element) return
    let done = false
    let controls: { stop: () => void } | undefined
    async function start(target: HTMLVideoElement) {
      const { BrowserQRCodeReader } = await import('@zxing/browser')
      if (done) return
      controls = await new BrowserQRCodeReader().decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } }, target,
        (code, _, stream) => {
          if (done || !code) return
          done = true
          stream.stop()
          onScan(code.getText())
        })
      if (done) controls.stop()
    }
    void start(element).catch(() => { if (!done) onError() })
    return () => {
      done = true
      controls?.stop()
      const stream = element.srcObject as MediaStream | null
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [active, onError, onScan])

  return <div className="relative grid h-64 place-items-center overflow-hidden rounded-2xl bg-slate-950 sm:h-80"
    style={{ backgroundImage: 'radial-gradient(ellipse at center,#114d4e,transparent 75%),radial-gradient(#ffffff22 1px, transparent 1px)', backgroundSize: 'auto,18px 18px' }}>
    {active && <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />}
    <div className="relative grid size-52 place-items-center rounded-2xl border border-teal-300/30">
      {[0,90,180,270].map(angle => <div key={angle} style={{ transform: 'rotate(' + angle + 'deg)' }} className="absolute inset-0">
        <div className="size-10 rounded-tl-2xl border-t-4 border-l-4 border-teal-300" />
      </div>)}
      {!active && <div className="text-center text-sm text-teal-50">
        <ScanLine className="mx-auto mb-3 size-10 text-teal-300" />Camera đang tắt
      </div>}
    </div>
  </div>
}
