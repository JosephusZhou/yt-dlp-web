#!/bin/bash

# 菜单选项
echo "请选择下载类型："
echo "1) 下载mp4"
echo "2) 下载mp3"
echo "3) 批量下载mp4"
read -p "请输入选项数字: " choice

# 获取URL
case $choice in
    1)
        read -p "请输入视频URL: " url
        echo "开始下载mp4..."
        yt-dlp --config-location mp4.conf "$url"
        ;;
    2)
        read -p "请输入视频URL: " url
        echo "开始下载mp3..."
        yt-dlp --config-location mp3.conf "$url"
        ;;
    3)
        read -p "请输入多个视频URL（用逗号分隔）: " urls
        echo "开始批量下载mp4..."
        > url.txt
        IFS=',' read -ra url_array <<< "$urls"
        for u in "${url_array[@]}"; do
            echo "$u" >> url.txt
        done
        yt-dlp --config-location batch_mp4.conf
        ;;
    *)
        echo "无效的选项"
        exit 1
        ;;
esac
