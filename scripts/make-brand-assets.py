"""
產生網站圖示全套與社群分享預覽圖（2026-11-27）

用法（在專案根目錄）：python scripts/make-brand-assets.py
需要：pip install playwright pillow，並執行過 playwright install chromium

輸出到 public/：
  favicon.svg、favicon.ico（16/32/48）、apple-touch-icon.png（180，滿版）
  icons/icon-192.png、icons/icon-512.png、icons/icon-192-maskable.png、icons/icon-512-maskable.png
  og-image.jpg（1200×630，LINE／Facebook 分享卡片）

素材（scripts/brand/）：
  school-logo.png      石門國小校徽（正式檔四角去白底，不重畫）
  og-schedule-shot.jpg 正式網站班級課表實際畫面
換學期不需要重做；改網站名稱或主色時再重跑。
"""
import pathlib
import subprocess
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / 'public'
BRAND = ROOT / 'scripts' / 'brand'
(PUB / 'icons').mkdir(exist_ok=True)

C1, C2, ACCENT = '#4f46e5', '#db2777', '#fbbf24'

# 課表圖示：漸層底＋白色課表板（表頭＋格子），一格標黃
def icon_svg(full_bleed=False, scale=1.0):
    rx = 0 if full_bleed else 14
    s = scale
    # 以 64×64 為座標，內容整體依 scale 縮放置中（maskable 要留安全區）
    t = f'translate({32 - 32 * s} {32 - 32 * s}) scale({s})'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{C1}"/><stop offset="1" stop-color="{C2}"/></linearGradient></defs>
<rect width="64" height="64" rx="{rx}" fill="url(#g)"/>
<g transform="{t}">
<rect x="11" y="13" width="42" height="40" rx="7" fill="#fff"/>
<rect x="11" y="13" width="42" height="11" rx="7" fill="#e0e7ff"/>
<rect x="11" y="19" width="42" height="5" fill="#e0e7ff"/>
<rect x="19" y="9" width="5" height="9" rx="2.5" fill="#fff"/>
<rect x="40" y="9" width="5" height="9" rx="2.5" fill="#fff"/>
<rect x="16" y="28" width="9" height="8" rx="2" fill="#c7d2fe"/>
<rect x="27.5" y="28" width="9" height="8" rx="2" fill="{ACCENT}"/>
<rect x="39" y="28" width="9" height="8" rx="2" fill="#c7d2fe"/>
<rect x="16" y="40" width="9" height="8" rx="2" fill="#c7d2fe"/>
<rect x="27.5" y="40" width="9" height="8" rx="2" fill="#c7d2fe"/>
<rect x="39" y="40" width="9" height="8" rx="2" fill="#fbcfe8"/>
</g></svg>'''

def render_png(page, svg, size, out):
    page.set_viewport_size({'width': size, 'height': size})
    page.set_content(f'<html><body style="margin:0;background:transparent">'
                     f'<div style="width:{size}px;height:{size}px">{svg.replace("<svg ", f"<svg width={size} height={size} ", 1)}</div></body></html>')
    page.screenshot(path=str(out), omit_background=True, clip={'x': 0, 'y': 0, 'width': size, 'height': size})

OG_HTML = '''<html><head><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700;900&display=swap" rel="stylesheet"><style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;font-family:"Noto Sans TC";position:relative;overflow:hidden;
 background:radial-gradient(circle at 85% 15%,#fce7f3 0,transparent 45%),linear-gradient(140deg,#eef2ff 0%,#f5f3ff 55%,#fdf2f8 100%)}
.top{position:absolute;left:60px;top:52px;display:flex;align-items:center;gap:18px}
.logo{width:96px;height:96px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(79,70,229,.18)}
.logo img{width:86px;height:86px;object-fit:contain}
.school{font-size:30px;font-weight:900;color:#312e81}
.school small{display:block;font-size:20px;font-weight:700;color:#6366f1;margin-top:2px}
h1{position:absolute;left:60px;top:200px;font-size:84px;font-weight:900;line-height:1.08;color:#1e1b4b;letter-spacing:1px}
h1 span{background:linear-gradient(120deg,#4f46e5,#db2777);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{position:absolute;left:62px;top:400px;font-size:30px;font-weight:700;color:#475569}
.tags{position:absolute;left:60px;top:462px;display:flex;gap:12px}
.tag{background:#fff;border:3px solid #6366f1;color:#3730a3;border-radius:999px;padding:6px 20px;font-size:24px;font-weight:900}
.tag.p{border-color:#db2777;color:#9d174d}.tag.g{border-color:#16a34a;color:#166534}
.shot{position:absolute;right:-40px;top:150px;width:560px;height:336px;border-radius:20px;overflow:hidden;border:5px solid #fff;
 box-shadow:0 24px 48px rgba(67,56,202,.25);transform:rotate(-2deg)}
.shot img{width:100%;height:100%;object-fit:cover;object-position:left top}
.foot{position:absolute;left:0;right:0;bottom:0;height:64px;background:#4338ca;color:#fff;display:flex;align-items:center;padding:0 60px;font-size:26px;font-weight:900}
.foot span{margin-left:auto;font-weight:700;color:#c7d2fe;font-size:24px}
</style></head><body>
<div class="top"><div class="logo"><img src="school-logo.png"></div><div class="school">桃園市龍潭區石門國民小學<small>SMES Timetable</small></div></div>
<h1><span>SMES</span><br>課表查詢系統</h1>
<div class="sub">老師、班級、專科教室課表，隨時查</div>
<div class="tags"><span class="tag">教師課表</span><span class="tag p">班級課表</span><span class="tag g">專科教室</span></div>
<div class="shot"><img src="og-schedule-shot.jpg"></div>
<div class="foot">石門國小資訊組<span>cagoooo.github.io/course</span></div>
</body></html>'''

def main():
    (PUB / 'favicon.svg').write_text(icon_svg(), encoding='utf-8')
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page()
        for s in (16, 32, 48):
            render_png(page, icon_svg(), s, BRAND / f'_f{s}.png')
        render_png(page, icon_svg(full_bleed=True), 180, PUB / 'apple-touch-icon.png')
        for s in (192, 512):
            render_png(page, icon_svg(), s, PUB / 'icons' / f'icon-{s}.png')
            render_png(page, icon_svg(full_bleed=True, scale=0.72), s, PUB / 'icons' / f'icon-{s}-maskable.png')
        og_file = BRAND / '_og.html'
        og_file.write_text(OG_HTML, encoding='utf-8')
        og = b.new_page(viewport={'width': 1200, 'height': 630})
        og.goto(og_file.as_uri(), wait_until='networkidle')
        og.evaluate('document.fonts.ready')
        og.wait_for_timeout(800)
        og.screenshot(path=str(BRAND / '_og.png'))
        og_file.unlink()
        b.close()
    imgs = [Image.open(BRAND / f'_f{s}.png').convert('RGBA') for s in (16, 32, 48)]
    imgs[2].save(PUB / 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)], append_images=imgs[:2])
    Image.open(BRAND / '_og.png').convert('RGB').save(PUB / 'og-image.jpg', quality=88, optimize=True)
    for f in BRAND.glob('_*.png'):
        f.unlink()
    for f in ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'og-image.jpg']:
        print(f, (PUB / f).stat().st_size, 'bytes')

if __name__ == '__main__':
    main()
