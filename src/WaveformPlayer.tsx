import { useState } from 'react'
import WavesurferPlayer from '@wavesurfer/react'
import type WaveSurfer from 'wavesurfer.js'

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '0:00'
  const wholeSeconds = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(wholeSeconds / 60)
  return `${minutes}:${String(wholeSeconds % 60).padStart(2, '0')}`
}

export default function WaveformPlayer({ src }: { src: string }) {
  const [wavesurfer, setWavesurfer] = useState<WaveSurfer | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [showWave, setShowWave] = useState(false)
  const [error, setError] = useState('')
  const playButtonLabel = isPlaying ? 'Pause' : 'Play'

  return (
    <div className="waveform-player">
      <div className="waveform-visual" hidden={!showWave}>
        <WavesurferPlayer
          url={src}
          height={96}
          waveColor="#8a8a8a"
          progressColor="#207f5c"
          cursorColor="var(--color-wave-cursor)"
          cursorWidth={2}
          barWidth={2}
          barGap={1}
          barRadius={2}
          normalize
          dragToSeek
          onReady={instance => {
            setWavesurfer(instance)
            setDuration(instance.getDuration())
            setCurrentTime(0)
            setIsPlaying(false)
            instance.setPlaybackRate(playbackRate, true)
            setError('')
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onFinish={() => setIsPlaying(false)}
          onTimeupdate={(_instance, time) => setCurrentTime(time)}
          onError={(_instance, loadError) => {
            setError(`Audio could not be loaded: ${loadError.message}`)
            setIsPlaying(false)
          }}
        />
      </div>
      {!showWave && (
        <input
          className="audio-scrubber"
          type="range"
          aria-label="Playback position"
          min="0"
          max={duration}
          step="0.01"
          value={Math.min(currentTime, duration)}
          disabled={!wavesurfer || !!error}
          onChange={event => {
            const time = Number(event.target.value)
            setCurrentTime(time)
            wavesurfer?.setTime(time)
          }}
        />
      )}
      <div className="waveform-controls">
        <button
          type="button"
          title={playButtonLabel}
          disabled={!wavesurfer || !!error}
          onClick={() => void wavesurfer?.playPause()}
        >{playButtonLabel}</button>
        <output aria-live="off">
          {formatTime(currentTime)} / {formatTime(duration)}
        </output>
        <label htmlFor="playback-speed">Playback Rate</label>
        <select
          id="playback-speed"
          value={playbackRate}
          disabled={!wavesurfer || !!error}
          onChange={event => {
            const rate = Number(event.target.value)
            setPlaybackRate(rate)
            wavesurfer?.setPlaybackRate(rate, true)
          }}
        >
          <option value={0.5}>0.50x</option>
          <option value={0.75}>0.75x</option>
          <option value={1}>1.00x</option>
          <option value={1.25}>1.25x</option>
          <option value={1.5}>1.50x</option>
          <option value={1.75}>1.75x</option>
          <option value={2}>2.00x</option>
        </select>
        <label className="wave-toggle">
          <input
            type="checkbox"
            checked={showWave}
            onChange={event => setShowWave(event.target.checked)}
          />
          Show Wave
        </label>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}{' '}
          <a href={src} target="_blank" rel="noopener noreferrer">Open audio file</a>
        </p>
      )}
    </div>
  )
}
