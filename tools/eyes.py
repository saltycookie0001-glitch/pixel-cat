import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import os; SP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'assets','sprites') + os.sep
for nm in ['sit','walk','pounce','scared','play']:
    a=np.asarray(Image.open(SP+nm+'.png').convert('RGBA')).astype(int)
    r,g,b,al=a[...,0],a[...,1],a[...,2],a[...,3]
    gm=(al>0)&(g>r+5)&(g>b+30)
    lab,n=ndi.label(gm,structure=np.ones((3,3)))
    print(nm)
    for i,o in enumerate(ndi.find_objects(lab)):
        s=(lab==i+1).sum()
        if s>=6: print('  ',o[1].start,o[0].start,o[1].stop,o[0].stop,s)
