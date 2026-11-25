from pathlib import Path
import subprocess as p
import sys
import numpy as np
from scipy.ndimage import gaussian_filter, median_filter
root=Path(__file__).parent
src=root/(sys.argv[1]+'.exr')
dest=root/(sys.argv[1]+'-web.exr')
w=h=1280
raw=p.check_output(['ffmpeg','-hide_banner','-loglevel','error','-i',str(src),'-frames:v','1','-pix_fmt','gbrpf32le','-f','rawvideo','-'])
atlas=np.frombuffer(raw,dtype='<f4').reshape(3,h,w)
atlas=np.nan_to_num(atlas).clip(0,12)
weight=(np.max(atlas,axis=0)>.00004).astype(np.float32)
extension=gaussian_filter(weight,2.6)
channels=[]
for plane in atlas:
    smooth=gaussian_filter(plane,2.6)/np.maximum(extension,.0001)
    median=median_filter(np.where(weight>0,plane,smooth),size=5)
    filtered=gaussian_filter(median,2.0)
    confidence=np.minimum(1,extension*1.8)
    denoised=(filtered*.90+median*.10)*confidence
    channels.append(denoised)
p.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','gbrpf32le','-video_size',f'{w}x{h}','-i','-','-frames:v','1','-compression','zip16','-format','half',str(dest)],input=np.asarray(channels,dtype='<f4').tobytes(),check=True)
print('Filtered the diffuse lighting atlas and encoded it as half-float OpenEXR.')
