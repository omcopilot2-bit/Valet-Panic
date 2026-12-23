"""Render original arcade motor pairs offline with Python and NumPy."""
import wave
from pathlib import Path
import numpy as np

out = Path(__file__).resolve().parents[1]/'assets/sounds/voices'
out.mkdir(exist_ok=True)
sr = 16000
# Idle pulse rate, body resonance, syncopation, air, upper partial.
voices = {
    'sedan': (14,154,.18,.14,.21),
    'sedan-sports': (23,146,.35,.19,.4),
    'suv-luxury': (17,124,.15,.13,.23),
    'taxi': (12,185,.42,.21,.27),
    'hatchback-sports': (20,194,.17,.25,.35),
    'race': (34,230,.12,.23,.44),
    'race-future': (26,196,.05,.24,.13),
    'tractor': (6,137,.52,.15,.32),
    'firetruck': (11,110,.29,.2,.36),
    'truck': (15,132,.57,.16,.29),
    'delivery': (10,177,.36,.12,.17),
    'limousine': (24,131,.09,.09,.14)
}

def render(name, spec, seconds, power, rng):
    cadence, pitch, swing, air, sparkle = spec
    n = round(seconds*sr)
    t = np.arange(n)/sr
    phase = 2*np.pi*t/seconds
    rate = cadence*(2.2 if power else 1)
    if name == 'race-future':
        # Smooth glider, with a moving fifth above the motor.
        u = phase*round(pitch*seconds*(1.54 if power else .82)/2)
        u += .31*np.sin(phase*3)
        body = .58*np.sin(2*u)+.21*np.sin(3*u)+.08*np.sin(4*u)
    else:
        # Each soft rubbery exhaust puff bends down in pitch. Vary its
        # length and strength, and wrap the tail into the start of the bank.
        body = np.zeros(n)
        count = 2*round(seconds*rate/2)
        dt = np.arange(round(.136*sr))/sr
        for i in range(count):
            offset = (i+rng.uniform(-.055,.055)+swing*.18*(i%2))*n/count
            f = pitch*(1.43 if power else 1)*rng.uniform(.95,1.05)
            u = 2*np.pi*f*(.74*dt+.011*(1-np.exp(-dt/.018)))
            envelope = (1-np.exp(-dt/.0025))*np.exp(-dt*max(36,rate*1.5))
            pulse = np.sin(u)+sparkle*np.sin(2*u+.4)+.09*np.sin(3*u)
            body[(round(offset)+np.arange(dt.size))%n] += pulse*envelope*(1-swing*(i%2))*rng.uniform(.87,1.13)
    # Soft tyre and intake texture, with no sharp high-frequency hiss.
    hz = np.fft.rfftfreq(n,1/sr)
    noise = np.fft.rfft(rng.normal(size=n))
    noise *= np.minimum(1,(hz/310)**2)/(1+(hz/(1150 if power else 740))**4)
    breath = np.fft.irfft(noise,n)
    # A soft pitched core binds the separate pops into one rounded motor.
    base = pitch*(.92 if power else .59)
    u = phase*round(base*seconds)+.28*np.sin(phase*4)+.16*np.sin(phase*9)
    hum = np.sin(u)+.48*np.sin(2*u+.23)+.16*np.sin(3*u+.4)
    balance = .85 if cadence<12 else .61 if cadence<20 else .42
    if name=='race-future':
        balance = 1
    y = balance*body/body.std()+(1-balance)*hum/hum.std()+air*breath/breath.std()
    y = np.tanh(y*.41)*.83
    return (y*32767).astype('<i2').tobytes()

for seed,(name,spec) in enumerate(voices.items()):
    rng = np.random.default_rng(871+seed)
    with wave.open(str(out/(name+'.wav')), 'wb') as bank:
        bank.setparams((1,2,sr,0,'NONE',''))
        for power,duration in enumerate([2.44,2.92]):
            bank.writeframes(render(name,spec,duration,power,rng))
