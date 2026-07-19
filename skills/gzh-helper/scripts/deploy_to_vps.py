#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
将 VPS 发布服务部署到 119.29.168.239
运行方式：python deploy_to_vps.py
前提：VPS 已开启文件共享（SMB）或可通过 pysftp/paramiko 上传
"""

import os, sys, shutil, zipfile

VPS_IP = "119.29.168.239"
LOCAL_SKILL = os.path.dirname(os.path.abspath(__file__))
VPS_DEPLOY_PATH = r"C:\gzh-publish"  # VPS 上的部署路径

def make_deploy_zip():
    """打包所有需要部署的文件"""
    zip_path = r"C:\Users\19586\WorkBuddy\Claw\gzh_publish_deploy.zip"
    files_to_pack = [
        (os.path.join(LOCAL_SKILL, "scripts", "vps_server.py"), "vps_server.py"),
        (os.path.join(LOCAL_SKILL, "scripts", "publish_to_draft.py"), "publish_to_draft.py"),
    ]
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for src, arcname in files_to_pack:
            if os.path.exists(src):
                zf.write(src, arcname)
                print(f"[打包] {arcname}")
    print(f"\n✅ 部署包已生成: {zip_path}")
    return zip_path

def generate_install_script():
    """生成 VPS 端安装脚本"""
    script = rf"""@echo off
REM VPS 安装脚本 — 在 119.29.168.239 上运行
REM 1. 创建目录
if not exist "C:\gzh-publish" mkdir "C:\gzh-publish"

REM 2. 解压部署包（需先手动上传 gzh_publish_deploy.zip 到 VPS）
powershell -Command "Expand-Archive -Path 'C:\gzh_publish_deploy.zip' -DestinationPath 'C:\gzh-publish' -Force"

REM 3. 安装依赖
pip install flask requests -q

REM 4. 启动服务（前台测试）
cd /d C:\gzh-publish
python vps_server.py

REM 5. 永久部署：用 nssm 注册为服务（取消下面注释）
REM nssm install GzhPublish "C:\Python311\python.exe" "C:\gzh-publish\vps_server.py"
REM nssm start GzhPublish
"""
    path = r"C:\Users\19586\WorkBuddy\Claw\install_gzh_vps.bat"
    with open(path, "w", encoding="utf-8") as f:
        f.write(script)
    print(f"[脚本] VPS 安装脚本已生成: {path}")
    return path

if __name__ == "__main__":
    print("=" * 50)
    print("GZH 发布服务 → VPS 部署工具")
    print("=" * 50)
    zip_path = make_deploy_zip()
    script_path = generate_install_script()
    print("\n下一步：")
    print(f"1. 将 {zip_path} 上传到 VPS C:\\ 根目录")
    print(f"2. 在 VPS 上运行 C:\\install_gzh_vps.bat")
    print(f"3. 确保 VPS 防火墙放行端口 8010")
