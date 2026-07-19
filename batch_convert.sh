#!/bin/bash

# 批量转换钢筋优化文档为MD格式
# 支持: PDF, PPT, PPTX, DOCX → Markdown

INPUT_DIR="F:/钢筋优化"
OUTPUT_DIR="F:/钢筋优化/converted"
LOG_FILE="$OUTPUT_DIR/conversion.log"

# 创建输出目录
mkdir -p "$OUTPUT_DIR"

# 日志函数
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# 转换PDF
convert_pdf() {
    local input_file="$1"
    local filename=$(basename "$input_file" .pdf)
    local output_file="$OUTPUT_DIR/${filename}.md"

    log "转换PDF: $filename"

    # 使用pdftotext提取文本
    pdftotext -layout -enc UTF-8 "$input_file" "$output_file.txt" 2>/dev/null

    if [ $? -eq 0 ] && [ -s "$output_file.txt" ]; then
        # 添加文件头信息
        {
            echo "# ${filename}"
            echo ""
            echo "**原始文件**: $(basename "$input_file")"
            echo "**文件大小**: $(du -h "$input_file" | cut -f1)"
            echo "**转换日期**: $(date '+%Y-%m-%d')"
            echo ""
            echo "---"
            echo ""
            cat "$output_file.txt"
        } > "$output_file"

        rm "$output_file.txt"
        log "✓ 转换成功: $filename.md"
        return 0
    else
        log "✗ 转换失败: $filename"
        return 1
    fi
}

# 转换PPT/PPTX
convert_pptx() {
    local input_file="$1"
    local filename=$(basename "$input_file" .pptx)
    local output_file="$OUTPUT_DIR/${filename}.md"

    log "转换PPTX: $filename"

    # 使用pandoc转换
    pandoc "$input_file" -t markdown -o "$output_file" 2>/dev/null

    if [ $? -eq 0 ] && [ -s "$output_file" ]; then
        # 添加文件头信息
        {
            echo "# ${filename}"
            echo ""
            echo "**原始文件**: $(basename "$input_file")"
            echo "**文件大小**: $(du -h "$input_file" | cut -f1)"
            echo "**转换日期**: $(date '+Y-%m-%d')"
            echo ""
            echo "---"
            echo ""
            cat "$output_file"
        } > "$output_file.tmp" && mv "$output_file.tmp" "$output_file"

        log "✓ 转换成功: $filename.md"
        return 0
    else
        log "✗ 转换失败: $filename"
        return 1
    fi
}

# 转换DOCX
convert_docx() {
    local input_file="$1"
    local filename=$(basename "$input_file" .docx)
    local output_file="$OUTPUT_DIR/${filename}.md"

    log "转换DOCX: $filename"

    # 使用pandoc转换
    pandoc "$input_file" -t markdown -o "$output_file" 2>/dev/null

    if [ $? -eq 0 ] && [ -s "$output_file" ]; then
        # 添加文件头信息
        {
            echo "# ${filename}"
            echo ""
            echo "**原始文件**: $(basename "$input_file")"
            echo "**文件大小**: $(du -h "$input_file" | cut -f1)"
            echo "**转换日期**: $(date '+%Y-%m-%d')"
            echo ""
            echo "---"
            echo ""
            cat "$output_file"
        } > "$output_file.tmp" && mv "$output_file.tmp" "$output_file"

        log "✓ 转换成功: $filename.md"
        return 0
    else
        log "✗ 转换失败: $filename"
        return 1
    fi
}

# 主程序
log "========================================="
log "开始批量转换文档"
log "输入目录: $INPUT_DIR"
log "输出目录: $OUTPUT_DIR"
log "========================================="

# 统计
total=0
success=0
failed=0

# 转换所有PDF
for file in "$INPUT_DIR"/*.pdf; do
    if [ -f "$file" ]; then
        ((total++))
        if convert_pdf "$file"; then
            ((success++))
        else
            ((failed++))
        fi
    fi
done

# 转换所有PPTX
for file in "$INPUT_DIR"/*.pptx; do
    if [ -f "$file" ]; then
        ((total++))
        if convert_pptx "$file"; then
            ((success++))
        else
            ((failed++))
        fi
    fi
done

# 转换所有DOCX
for file in "$INPUT_DIR"/*.docx; do
    if [ -f "$file" ]; then
        ((total++))
        if convert_docx "$file"; then
            ((success++))
        else
            ((failed++))
        fi
    fi
done

log "========================================="
log "转换完成"
log "总计: $total 个文件"
log "成功: $success 个"
log "失败: $failed 个"
log "========================================="
