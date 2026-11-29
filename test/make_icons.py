from PIL import Image, ImageDraw

SIZE = 256
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# 蓝色圆底
d.ellipse([8, 8, SIZE - 8, SIZE - 8], fill=(0, 174, 236, 255))

# 白色表盘
cx = cy = SIZE // 2
d.ellipse([54, 54, SIZE - 54, SIZE - 54], outline=(255, 255, 255, 255), width=15)

# 指针：指向 10 点方向 + 3 点方向，暗示“回溯时间”
d.line([cx, cy, cx - 34, cy - 34], fill=(255, 255, 255, 255), width=15)
d.line([cx, cy, cx + 34, cy + 14], fill=(255, 255, 255, 255), width=15)

# 中心点
r = 12
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))

for s in (16, 32, 48, 128):
    img.resize((s, s), Image.LANCZOS).save(rf"icons/icon{s}.png")

print("icons done")
