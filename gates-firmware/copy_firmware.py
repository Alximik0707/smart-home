Import("env")
import os, shutil, re

def copy_firmware(source, target, env):
    pio_env = env.subst("$PIOENV")
    if pio_env == "gates-relay-x4":
        src_file, out_dir = "src/gates_main.cpp", "relay-x4"
    elif pio_env == "gate2-battery":
        src_file, out_dir = "src/gate2_battery.cpp", "battery-c3"
    else:
        return

    with open(src_file, "r", encoding="utf-8") as f:
        text = f.read()
    m = re.search(r'#define\s+FW_VER\s+"([^"]+)"', text)
    ver = m.group(1) if m else "unknown"

    build_dir = env.subst("$BUILD_DIR")
    src = os.path.join(build_dir, "firmware.bin")
    if not os.path.exists(src):
        print("firmware.bin not found:", src)
        return

    dst_dir = os.path.join("..", "firmware", "gates", out_dir)
    os.makedirs(dst_dir, exist_ok=True)
    # Remove only old bins, keep the folder clean
    for name in os.listdir(dst_dir):
        if name.startswith("firmware_") and name.endswith(".bin"):
            os.remove(os.path.join(dst_dir, name))

    dst = os.path.join(dst_dir, "firmware_" + ver + ".bin")
    shutil.copy2(src, dst)
    print("Copied firmware to", os.path.abspath(dst))

env.AddPostAction("buildprog", copy_firmware)
