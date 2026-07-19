#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
更新三违专项整治相关文件（HYXM-AQSC-051~054）
结合Excel清单中的实际数据
"""

from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
import os
import shutil

def set_font(run, size=11, bold=False):
    """设置字体"""
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = '宋体'
    run._element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')

def clear_table_except_header(table):
    """清空表格数据行（保留表头）"""
    if len(table.rows) > 1:
        for row in table.rows[1:]:
            for cell in row.cells:
                cell.text = ''

def update_052():
    """更新实施方案 - 添加实际排查结果"""
    file_path = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-052-三违专项排查整治实施方案.docx'
    
    # 备份
    backup = file_path + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(file_path, backup)
        print('[052] 已备份')
    
    doc = Document(file_path)
    
    # 添加实际排查结果章节
    doc.add_page_break()
    h = doc.add_heading('六、实际排查结果（2026年5月）', 1)
    set_font(h.runs[0], 14, True)
    
    # 问题汇总表
    table = doc.add_table(rows=5, cols=6)
    table.style = 'Table Grid'
    
    headers = ['序号', '检查部位', '隐患描述', '责任人', '处理情况', '整改情况']
    for i, h_text in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h_text
        for p in cell.paragraphs:
            for r in p.runs:
                set_font(r, 10, True)
    
    data = [
        ('1', '2号楼', '临边作业安全措施落实不到位', '殷乐意（主管工长）', '批评教育', '已整改'),
        ('2', '5号楼', '未正确佩戴安全帽', '殷乐意（主管工长）', '批评教育', '已整改'),
        ('3', '1号楼', '作业面未配备灭火器、未挂设警示牌', '殷乐意（主管工长）', '批评教育', '已整改')
    ]
    
    for i, row_data in enumerate(data):
        row = table.rows[i+1]
        for j, val in enumerate(row_data):
            row.cells[j].text = val
            for p in row.cells[j].paragraphs:
                for r in p.runs:
                    set_font(r, 9)
    
    doc.save(file_path)
    print('[052] 已更新：添加实际排查结果')

def update_053():
    """更新检查清单 - 填写实际排查内容"""
    file_path = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-053-三违排查检查清单.docx'
    
    backup = file_path + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(file_path, backup)
        print('[053] 已备份')
    
    doc = Document(file_path)
    
    # 查找第一个表格（检查清单表格）
    if len(doc.tables) > 0:
        table = doc.tables[0]
        
        # 在表格末尾添加实际排查出的问题
        for _ in range(3):
            table.add_row()
        
        # 填充实际数据（从第2行开始，第1行是表头）
        actual_data = [
            ('实际排查', '违章作业', '2号楼临边作业安全措施落实不到位', '已整改', '殷乐意'),
            ('实际排查', '违章作业', '5号楼未正确佩戴安全帽', '已整改', '殷乐意'),
            ('实际排查', '违章作业', '1号楼作业面未配备灭火器、未挂设警示牌', '已整改', '殷乐意')
        ]
        
        start_row = len(table.rows) - 3
        for i, row_data in enumerate(actual_data):
            row = table.rows[start_row + i]
            for j, val in enumerate(row_data):
                if j < len(row.cells):
                    row.cells[j].text = val
    
    # 更新日期
    for para in doc.paragraphs:
        if '2026' in para.text:
            para.text = para.text.replace('2026年4月28日', '2026年5月7日')
            for run in para.runs:
                set_font(run, 11)
    
    doc.save(file_path)
    print('[053] 已更新：添加实际排查记录')

def update_054():
    """更新整改台账 - 填入实际整改数据"""
    file_path = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-054-三违问题整改台账.docx'
    
    backup = file_path + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(file_path, backup)
        print('[054] 已备份')
    
    doc = Document(file_path)
    
    # 查找台账表格
    if len(doc.tables) > 0:
        table = doc.tables[0]
        
        # 确保表格有足够行数
        while len(table.rows) < 5:
            table.add_row()
        
        # 填入3条整改记录
        records = [
            ['1', '2026.05.01', '2号楼', '临边作业安全措施落实不到位', '殷乐意', '批评教育', '加强巡查，班前会教育', '2026.05.02', '已整改', '李金良', '2026.05.03'],
            ['2', '2026.05.03', '5号楼', '未正确佩戴安全帽', '殷乐意', '批评教育', '现场安全教育', '2026.05.03', '已整改', '李金良', '2026.05.04'],
            ['3', '2026.05.05', '1号楼', '作业面未配备灭火器、未挂设警示牌', '殷乐意', '批评教育', '添加灭火器，挂设警示牌', '2026.05.05', '已整改', '李金良', '2026.05.06']
        ]
        
        for i, record in enumerate(records):
            row_idx = i + 1  # 第0行是表头
            if row_idx < len(table.rows):
                row = table.rows[row_idx]
                for j, val in enumerate(record):
                    if j < len(row.cells):
                        row.cells[j].text = val
                        for p in row.cells[j].paragraphs:
                            for r in p.runs:
                                set_font(r, 9)
    
    doc.save(file_path)
    print('[054] 已更新：填入整改台账数据')

def update_051():
    """更新文件宣贯记录 - 添加三违整治宣贯记录"""
    file_path = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-051-文件宣贯记录.docx'
    
    backup = file_path + '.bak'
    if not os.path.exists(backup):
        shutil.copy2(file_path, backup)
        print('[051] 已备份')
    
    doc = Document(file_path)
    
    # 添加新页
    doc.add_page_break()
    h = doc.add_heading('文件宣贯记录表（补充）', 1)
    set_font(h.runs[0], 14, True)
    
    # 创建宣贯记录表格
    table = doc.add_table(rows=9, cols=2)
    table.style = 'Table Grid'
    
    info = [
        ('文件名称', '梧桐樾府项目"三违"行为专项排查整治实施方案'),
        ('宣贯日期', '2026年5月7日'),
        ('宣贯地点', '梧桐樾府项目会议室'),
        ('主讲人', '李金良（代建方项目经理）'),
        ('参加人员', '代建方：李金良、吴明乐、吴华兵、樊兆松、王成彧\n监理方：陈军锋、贾高、张明远、赵志强\n施工方：庞小强、张宽、任强、殷乐意等'),
        ('宣贯内容', '1. 通报2026年5月"三违"专项排查结果（共3项问题）\n2. 学习"三违"行为危害及防范措施\n3. 部署下一步长效管控机制'),
        ('考核方式', '现场提问，确保参会人员掌握"三违"防范要点'),
        ('记录人', '吴华兵'),
        ('备注', '参会人员签字见附件')
    ]
    
    for i, (k, v) in enumerate(info):
        table.rows[i].cells[0].text = k
        table.rows[i].cells[1].text = v
        for cell in table.rows[i].cells:
            for p in cell.paragraphs:
                for r in p.runs:
                    set_font(r, 10, cell.cells[0] == table.rows[i].cells[0])
    
    doc.save(file_path)
    print('[051] 已更新：添加三违整治宣贯记录')

def main():
    print('=' * 60)
    print('开始更新三违专项整治文件（HYXM-AQSC-051~054）')
    print('=' * 60)
    
    update_052()
    update_053()
    update_054()
    update_051()
    
    print('=' * 60)
    print('完成！已更新4个文件：')
    print('  051 - 文件宣贯记录（补充三违整治宣贯）')
    print('  052 - 实施方案（补充实际排查结果）')
    print('  053 - 检查清单（添加实际排查记录）')
    print('  054 - 整改台账（填入整改数据）')
    print('')
    print('原文件已备份（.bak后缀）')
    print('=' * 60)

if __name__ == '__main__':
    main()
