import sys,soundfile as sf,numpy as np
sys.path.insert(0,'../../scripts/voice')
from kokoro_onnx import Kokoro
k=Kokoro('models/kokoro-v1.0.onnx','models/voices-v1.0.bin')
L=["Voici le corps humain. Il marche.","Il court.","Il joue.","Et chaque muscle s'allume au moment où il travaille.","On voit le cœur battre, et les poumons se remplir.","On ouvre le corps, là où l'on veut.","On comprend une maladie, de l'état sain jusqu'au traitement.","Au primaire, on joue.","Au collège, on enquête.","Au lycée, on expérimente.","À l'université, on approfondit.","Anatomia. L'anatomie, du primaire à l'université."]
for i,t in enumerate(L):
    a,sr=k.create(t,voice='ff_siwis',speed=0.95,lang='fr-fr'); sf.write(f'v{i:02}.wav',a,sr); print(i,round(len(a)/sr,2),t)
