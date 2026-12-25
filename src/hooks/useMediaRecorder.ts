import { useCallback, useEffect, useRef, useState } from 'react'

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus'
]

export function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return PREFERRED_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
}

export function useMediaRecorder() {
  const [supported, setSupported] = useState(
    typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined'
  )
  const [recording, setRecording] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const urlRef = useRef<string | null>(null)
  const stopRequestedRef = useRef(false)
  const stopResolversRef = useRef<Array<(blob: Blob | null) => void>>([])
  const discardRef = useRef(false)

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  const revokeUrl = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
    setAudioUrl(null)
  }, [])

  const start = useCallback(async () => {
    setError(null)
    revokeUrl()
    setBlob(null)
    chunksRef.current = []
    stopRequestedRef.current = false
    discardRef.current = false
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSupported(false)
      setError('当前浏览器不支持录音，你仍然可以口述并使用实时字幕或文字作答。')
      return
    }
    setPreparing(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = pickAudioMimeType()
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        let usable: Blob | null = null
        if (!discardRef.current) {
          const finalBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'audio/webm'
          })
          usable = finalBlob.size > 0 ? finalBlob : null
          setBlob(usable)
          if (usable) {
            const url = URL.createObjectURL(usable)
            urlRef.current = url
            setAudioUrl(url)
          }
        }
        cleanupStream()
        setRecording(false)
        setPreparing(false)
        mediaRecorderRef.current = null
        const resolvers = stopResolversRef.current.splice(0)
        resolvers.forEach((resolve) => resolve(usable))
      }
      recorder.onerror = () => {
        setError('录音出现异常，但文字转写仍然可用。')
        setRecording(false)
        setPreparing(false)
      }
      recorder.start(250)
      setRecording(true)
      setPreparing(false)
      if (stopRequestedRef.current) {
        try {
          recorder.stop()
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setPreparing(false)
      setRecording(false)
      setSupported(false)
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '没有麦克风权限。你仍然可以口述并使用实时字幕或文字作答。'
          : '无法启动麦克风，请检查设备或继续用文字作答。'
      setError(message)
    }
  }, [cleanupStream, revokeUrl])

  const stop = useCallback(async (): Promise<Blob | null> => {
    stopRequestedRef.current = true
    const recorder = mediaRecorderRef.current
    if (!recorder || recorder.state === 'inactive') {
      setRecording(false)
      return blob
    }
    return new Promise((resolve) => {
      stopResolversRef.current.push(resolve)
      try {
        recorder.stop()
      } catch {
        const resolvers = stopResolversRef.current.splice(0)
        resolvers.forEach((item) => item(null))
      }
    })
  }, [blob])

  const reset = useCallback(() => {
    stopRequestedRef.current = true
    discardRef.current = true
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        // ignore
      }
    }
    cleanupStream()
    revokeUrl()
    chunksRef.current = []
    setBlob(null)
    setRecording(false)
    setPreparing(false)
    setError(null)
  }, [cleanupStream, revokeUrl])

  useEffect(() => {
    return () => {
      stopRequestedRef.current = true
      discardRef.current = true
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          // ignore
        }
      }
      cleanupStream()
      revokeUrl()
    }
  }, [cleanupStream, revokeUrl])

  return {
    supported,
    recording,
    preparing,
    blob,
    audioUrl,
    error,
    start,
    stop,
    reset
  }
}
