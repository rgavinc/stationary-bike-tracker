import { useEffect, useMemo, useRef, useState } from 'react'
import FitnessCenterIcon from '@mui/icons-material/FitnessCenter'
import SpeedIcon from '@mui/icons-material/Speed'
import BluetoothIcon from '@mui/icons-material/Bluetooth'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Typography,
  Alert,
} from '@mui/material'
import { programs } from './programs.js'

const formatTime = (seconds) => {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  return `${minutes}:${remaining.toString().padStart(2, '0')}`
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const buildTimeline = (program) => {
  const timeline = []
  let offset = 0

  program.segments.forEach((segment) => {
    const duration = segment.durationMinutes * 60

    if (segment.type === 'steady') {
      timeline.push({
        start: offset,
        end: offset + duration,
        label: segment.label,
        resistance: segment.resistance,
        cadence: segment.cadence,
      })
    }

    if (segment.type === 'ramp') {
      const rampBlocks = Math.max(1, Math.floor(duration / 120))
      const step = (segment.endResistance - segment.startResistance) / rampBlocks
      for (let i = 0; i < rampBlocks; i += 1) {
        const resistanceValue = Math.round(segment.startResistance + step * i)
        timeline.push({
          start: offset,
          end: offset + 120,
          label: `${segment.label} ${i + 1}`,
          resistance: [resistanceValue, resistanceValue],
          cadence: segment.cadence,
        })
        offset += 120
      }
      offset -= 120
    }

    if (segment.type === 'interval') {
      const cycleSeconds = segment.cycleSeconds
      const cycles = Math.floor(duration / cycleSeconds)
      for (let i = 0; i < cycles; i += 1) {
        timeline.push({
          start: offset,
          end: offset + cycleSeconds / 2,
          label: `${segment.on.label} ${i + 1}`,
          resistance: segment.on.resistance,
          cadence: segment.on.cadence,
          intensity: 'on',
        })
        offset += cycleSeconds / 2
        timeline.push({
          start: offset,
          end: offset + cycleSeconds / 2,
          label: `${segment.off.label} ${i + 1}`,
          resistance: segment.off.resistance,
          cadence: segment.off.cadence,
          intensity: 'off',
        })
        offset += cycleSeconds / 2
      }
      offset -= cycleSeconds * cycles
    }

    if (segment.type === 'cooldown') {
      for (let i = 0; i < segment.durationMinutes; i += 1) {
        const resistanceValue = Math.max(
          0,
          segment.startResistance - (segment.resistanceDropPerMinute || 0) * i,
        )
        timeline.push({
          start: offset,
          end: offset + 60,
          label: `${segment.label} ${i + 1}`,
          resistance: [resistanceValue, resistanceValue],
          cadence: segment.cadence,
        })
        offset += 60
      }
      offset -= 60
    }

    offset += duration
  })

  return timeline
}

const targetLabel = (target) => {
  if (!target) return '—'
  if (Array.isArray(target)) {
    return target[0] === target[1] ? `${target[0]}` : `${target[0]}–${target[1]}`
  }
  return target
}

function App() {
  const program = programs[0]
  const timeline = useMemo(() => buildTimeline(program), [program])
  const totalSeconds = program.durationMinutes * 60
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const [deviceName, setDeviceName] = useState('No device connected')
  const [connected, setConnected] = useState(false)
  const [status, setStatus] = useState('Ready to connect')
  const [bikeMetrics, setBikeMetrics] = useState({
    cadence: null,
    resistance: null,
    speed: null,
    distance: null,
  })
  const [alertMessage, setAlertMessage] = useState(null)
  const previousResistance = useRef(null)

  useEffect(() => {
    if (!running) return undefined
    const interval = window.setInterval(() => {
      setElapsed((current) => Math.min(current + 1, totalSeconds))
    }, 1000)
    return () => window.clearInterval(interval)
  }, [running, totalSeconds])

  const currentIndex = timeline.findIndex((item) => elapsed < item.end)
  const currentSegment = currentIndex >= 0 ? timeline[currentIndex] : timeline[timeline.length - 1]
  const nextSegment = timeline[currentIndex + 1] ?? null
  const currentStepRemaining = currentSegment ? Math.max(0, currentSegment.end - elapsed) : 0
  const totalRemaining = Math.max(0, totalSeconds - elapsed)
  const currentProgress = totalSeconds ? (elapsed / totalSeconds) * 100 : 0
  const currentSegmentProgress = currentSegment
    ? ((currentSegment.end - elapsed) / (currentSegment.end - currentSegment.start)) * 100
    : 0

  const simulatedCadence = currentSegment?.cadence
    ? Math.round((currentSegment.cadence[0] + currentSegment.cadence[1]) / 2)
    : 0
  const simulatedResistance = currentSegment?.resistance
    ? Math.round((currentSegment.resistance[0] + currentSegment.resistance[1]) / 2)
    : 0
  const simulatedSpeed = currentSegment
    ? clamp(Math.round((simulatedCadence / 90) * 20), 4, 24)
    : 0
  const simulatedDistance = Number(((elapsed / 3600) * simulatedSpeed).toFixed(2))

  const actualCadence = bikeMetrics.cadence ?? simulatedCadence
  const actualResistance = bikeMetrics.resistance ?? simulatedResistance
  const actualSpeed = bikeMetrics.speed ?? simulatedSpeed
  const odometer = bikeMetrics.distance ?? simulatedDistance

  useEffect(() => {
    if (!currentSegment) return
    const targetResistance = currentSegment.resistance
    const resistanceValue = Array.isArray(targetResistance)
      ? targetResistance[0]
      : targetResistance
    if (previousResistance.current !== null && previousResistance.current !== resistanceValue) {
      setAlertMessage(`Resistance change: ${targetLabel(targetResistance)}`)
      const tone = new (window.AudioContext || window.webkitAudioContext)()
      const oscillator = tone.createOscillator()
      const gain = tone.createGain()
      oscillator.frequency.value = 880
      gain.gain.value = 0.16
      oscillator.connect(gain)
      gain.connect(tone.destination)
      oscillator.start()
      oscillator.stop(tone.currentTime + 0.12)
      window.setTimeout(() => tone.close(), 200)
    }
    previousResistance.current = Array.isArray(targetResistance) ? targetResistance[0] : targetResistance
  }, [currentSegment])

  useEffect(() => {
    if (!alertMessage) return undefined
    const timer = window.setTimeout(() => setAlertMessage(null), 3200)
    return () => window.clearTimeout(timer)
  }, [alertMessage])

  const cadenceOutOfZone =
    bikeMetrics.cadence !== null && currentSegment && currentSegment.cadence
      ? bikeMetrics.cadence < currentSegment.cadence[0] || bikeMetrics.cadence > currentSegment.cadence[1]
      : false

  const handleStart = () => {
    if (elapsed >= totalSeconds) {
      setElapsed(0)
    }
    setRunning(true)
  }

  const handlePause = () => setRunning(false)

  const handleReset = () => {
    setRunning(false)
    setElapsed(0)
    setAlertMessage(null)
  }

  const handleConnect = async () => {
    if (!navigator.bluetooth) {
      setStatus('Web Bluetooth is not supported in this browser.')
      return
    }

    try {
      setStatus('Requesting Bluetooth device…')
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['fitness_machine', 'cycling_speed_and_cadence', 'cycling_power'],
      })
      setStatus('Connecting to bike…')
      const server = await device.gatt.connect()
      setConnected(true)
      setDeviceName(device.name || 'Stationary bike')
      setStatus(`Connected to ${device.name || 'bike'}`)
      device.addEventListener('gattserverdisconnected', () => {
        setConnected(false)
        setStatus('Bluetooth disconnected')
      })
      const service = await server.getPrimaryService('cycling_speed_and_cadence').catch(() => null)
      if (service) {
        const char = await service.getCharacteristic('csc_measurement').catch(() => null)
        if (char) {
          await char.startNotifications()
          char.addEventListener('characteristicvaluechanged', (event) => {
            const value = event.target.value
            if (!value) return
            const cadence = value.getUint16(1, true)
            setBikeMetrics((current) => ({ ...current, cadence }))
          })
        }
      }
    } catch (error) {
      console.warn(error)
      setStatus('Bluetooth connection failed. Please try again.')
      setConnected(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        p: { xs: 3, md: 4 },
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        maxWidth: 1440,
        mx: 'auto',
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
          <FitnessCenterIcon sx={{ fontSize: 40, color: '#fff' }} />
          <Box>
            <Typography variant="h4" component="h1" color="white">
              Stationary Bike Trainer
            </Typography>
            <Typography variant="body2" color="grey.300">
              Structured ride with Bluetooth connect, metrics, and guided intervals.
            </Typography>
          </Box>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="stretch">
          <Card
            sx={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              backdropFilter: 'blur(18px)',
            }}
          >
            <CardContent>
              <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                <BluetoothIcon />
                <Typography variant="subtitle2">Bluetooth</Typography>
              </Stack>
              <Typography variant="h6" color="text.primary">
                {connected ? <CheckCircleIcon fontSize="small" sx={{ mr: 1, color: '#4caf50' }} /> : <WarningAmberIcon fontSize="small" sx={{ mr: 1, color: '#fdd835' }} />}
                {connected ? 'Connected' : 'Not connected'}
              </Typography>
              <Typography variant="body2" color="grey.300">
                {deviceName}
              </Typography>
              <Typography variant="body2" color="grey.400" sx={{ mt: 1 }}>
                {status}
              </Typography>
            </CardContent>
          </Card>

          <Card
            sx={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              backdropFilter: 'blur(18px)',
            }}
          >
            <CardContent>
              <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                <SpeedIcon />
                <Typography variant="subtitle2">Program</Typography>
              </Stack>
              <Typography variant="h6" color="text.primary">
                {program.name}
              </Typography>
              <Typography variant="body2" color="grey.300">
                {program.description}
              </Typography>
              <Stack direction="row" spacing={1} mt={2}>
                <Chip label={`${program.durationMinutes} min`} color="secondary" />
                <Chip label={`${timeline.length} segments`} color="secondary" />
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.7fr 1fr' }, gap: 3 }}>
        <Card
          sx={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            backdropFilter: 'blur(18px)',
          }}
        >
          <CardContent>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h6">Ride Metrics</Typography>
              <Button variant="contained" color="primary" onClick={handleConnect} startIcon={<BluetoothIcon />}>
                Connect Bike
              </Button>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Box
                sx={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: 4,
                  p: 2,
                  flex: 1,
                }}
              >
                <Typography variant="subtitle2" gutterBottom>
                  Odometer
                </Typography>
                <Typography variant="h4">{odometer.toFixed(2)} mi</Typography>
              </Box>
              <Box
                sx={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: 4,
                  p: 2,
                  flex: 1,
                }}
              >
                <Typography variant="subtitle2" gutterBottom>
                  Speed
                </Typography>
                <Typography variant="h4">{actualSpeed.toFixed(1)} mi/h</Typography>
              </Box>
              <Box
                sx={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: 4,
                  p: 2,
                  flex: 1,
                }}
              >
                <Typography variant="subtitle2" gutterBottom>
                  Resistance
                </Typography>
                <Typography variant="h4">{actualResistance}</Typography>
              </Box>
              <Box
                sx={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: 4,
                  p: 2,
                  flex: 1,
                }}
              >
                <Typography variant="subtitle2" gutterBottom>
                  Cadence
                </Typography>
                <Typography variant="h4">{actualCadence} rpm</Typography>
              </Box>
            </Stack>

            {cadenceOutOfZone ? (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Cadence outside target zone! Stay within {targetLabel(currentSegment.cadence)} rpm.
              </Alert>
            ) : null}
          </CardContent>
        </Card>

        <Card
          sx={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            backdropFilter: 'blur(18px)',
          }}
        >
          <CardContent>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
              <Box>
                <Typography variant="h6">Workout Progress</Typography>
                <Typography variant="body2" color="grey.400">
                  Total remaining {formatTime(totalRemaining)}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" onClick={handleReset}>
                  Reset
                </Button>
                {running ? (
                  <Button variant="contained" color="secondary" onClick={handlePause}>
                    Pause
                  </Button>
                ) : (
                  <Button variant="contained" color="primary" onClick={handleStart}>
                    Start
                  </Button>
                )}
              </Stack>
            </Stack>

            <Box sx={{ mb: 2 }}>
              <LinearProgress variant="determinate" value={currentProgress} sx={{ height: 12, borderRadius: 6 }} />
            </Box>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              <Box sx={{ minWidth: 160 }}>
                <Typography variant="subtitle2">Current segment</Typography>
                <Typography variant="h5" sx={{ mt: 0.5 }}>
                  {currentSegment?.label || 'Complete'}
                </Typography>
                <Typography variant="body2" color="grey.500">
                  {currentStepRemaining > 0 ? `${formatTime(currentStepRemaining)} remaining` : 'Done'}
                </Typography>
              </Box>
              <Box sx={{ minWidth: 160 }}>
                <Typography variant="subtitle2">Target resistance</Typography>
                <Typography variant="h5">{targetLabel(currentSegment?.resistance)}</Typography>
              </Box>
              <Box sx={{ minWidth: 160 }}>
                <Typography variant="subtitle2">Target cadence</Typography>
                <Typography variant="h5">{targetLabel(currentSegment?.cadence)}</Typography>
              </Box>
            </Stack>

            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" color="grey.500" mb={1}>
                Next up
              </Typography>
              <Card variant="outlined" sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.04)' }}>
                <Typography variant="subtitle2" color="grey.300">
                  {nextSegment ? nextSegment.label : 'Ride complete'}
                </Typography>
                {nextSegment ? (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} mt={1}>
                    <Typography>{`Resistance ${targetLabel(nextSegment.resistance)}`}</Typography>
                    <Typography>{`Cadence ${targetLabel(nextSegment.cadence)} rpm`}</Typography>
                  </Stack>
                ) : null}
              </Card>
            </Box>
          </CardContent>
        </Card>
      </Box>

      {alertMessage ? (
        <Alert
          severity="info"
          sx={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            width: { xs: 'calc(100% - 48px)', sm: 380 },
          }}
        >
          {alertMessage}
        </Alert>
      ) : null}
    </Box>
  )
}

export default App
