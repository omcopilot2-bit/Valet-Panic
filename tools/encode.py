"""Encode captured gameplay at original speed, without audio."""
import subprocess as sp, os, tempfile, json
from pathlib import Path
ff = os.environ.get('FFMPEG','ffmpeg')
for shape, size in [('landscape','1920:1080'),('portrait','1080:1620')]:
    src = Path(tempfile.gettempdir()) / ('vp-'+shape)
    race = src.with_name(src.name+'-race')
    stages = json.loads((src/'stages.json').read_text())
    for variant in ('A','B'):
        out = Path('release')/variant
        video = out/(shape+'.mp4')
        frames = [out/(shape+'.jpg')]*7
        frames += [race/f'{i:04d}.jpg' for i in range(82,134)]
        frames += [src/f'{i:04d}.jpg' for i in range(9,stages[8]+39)]
        assert 375<=len(frames)<=500
        with sp.Popen([ff,'-y','-loglevel','error','-f','image2pipe','-framerate','25','-vcodec','mjpeg','-i','-','-vf','scale='+size+':flags=lanczos,setsar=1','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(video)],stdin=sp.PIPE) as proc:
            for f in frames: proc.stdin.write(f.read_bytes())
        assert proc.returncode==0 and video.stat().st_size<50_000_000
        sp.run([ff,'-v','error','-xerror','-i',str(video),'-f','null','-'],check=True)
        print(video, len(frames)/25,video.stat().st_size)
