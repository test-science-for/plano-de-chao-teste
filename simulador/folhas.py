# Folha de quadros de cada virada, tirada do vídeo do simulador.
import re, subprocess, sys

ff, pasta = sys.argv[1:3]
linhas = [l.split(' ', 1) for l in open(f'{pasta}/passos.log').read().splitlines()]
zero = next(float(t) for t, x in linhas if x == 'video')
for t, x in linhas:
    m = re.match(r'vira (\S+) (\S+) inicio', x)
    if m:
        subprocess.run([ff, '-v', 'error', '-y', '-ss', f'{max(0, float(t) - zero - .2):.2f}', '-t', '3', '-i', f'{pasta}/video.mov', '-an', '-vf', 'fps=12,scale=-2:300,tile=12x3', '-frames:v', '1', '-q:v', '6', f'{pasta}/j/v-{m[1]}-{m[2]}.jpg'])
