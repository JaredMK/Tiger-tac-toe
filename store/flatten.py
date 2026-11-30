# App Store screenshots, step 3: every PNG in store/screenshots as RGB with no alpha channel, the folder's size (checked).
import glob, os
from PIL import Image
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'screenshots', '*', '*.png'))):
    im = Image.open(f)
    assert '%dx%d' % im.size == os.path.basename(os.path.dirname(f)), (f, im.size)
    im.convert('RGB').save(f, optimize=True)
    print(os.path.basename(f), Image.open(f).mode, im.size)
