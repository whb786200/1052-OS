#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
重新生成三违专项整治四个文件（HYXM-AQSC-051~054）
结合Excel清单中的实际数据
"""

from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
import os

def set_font(run, size=11, bold=False, name='宋体'):
    """设置字体"""
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = name
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)

def set_para_font(para, size=12, bold=False, alignment=WD_ALIGN_PARAGRAPH.LEFT):
    """设置段落字体"""
    para.alignment = alignment
    for run in para.runs:
        set_font(run, size, bold)

def add_table_border(table):
    """添加表格边框"""
    from docx.oxml import OxmlElement
    tbl = table._tbl
    tblPr = tbl.tblPr
    tblBorders = OxmlElement('w:tblBorders')
    for border in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        border_elem = OxmlElement('w:{}'.format(border))
        border_elem.set(qn('w:val'), 'single')
        border_elem.set(qn('w:sz'), '4')
        border_elem.set(qn('w:space'), '0')
        border_elem.set(qn('w:color'), '000000')
        tblBorders.append(border_elem)
    tblPr.append(tblBorders)

def generate_051():
    """生成HYXM-AQSC-051-文件宣贯记录.docx"""
    output = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-051-文件宣贯记录.docx'
    
    doc = Document()
    
    # 标题
    title = doc.add_heading('文件宣贯记录表', 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(title.runs[0], 16, True)
    
    # 信息表格
    table = doc.add_table(rows=8, cols=2)
    table.style = 'Table Grid'
    add_table_border(table)
    
    info = [
        ('文件名称', '梧桐樾府项目"三违"行为专项排查整治实施方案'),
        ('宣贯日期', '2026年5月7日'),
        ('宣贯地点', '梧桐樾府项目会议室'),
        ('主讲人', '李金良（代建方项目经理）'),
        ('参加人员', '代建方：李金良、吴明乐、吴华兵、樊兆松、王成彧\n监理方：陈军锋、贾高、张明远、赵志强\n施工方：庞小强、张宽、任强、殷乐意等20人'),
        ('宣贯内容', '1. 通报2026年5月"三违"专项排查结果（共3项问题）\n2. 学习"三违"行为危害及防范措施\n3. 部署下一步长效管控机制与防范措施'),
        ('考核方式', '现场提问，确保参会人员掌握"三违"防范要点'),
        ('记录人', '吴华兵')
    ]
    
    for i, (k, v) in enumerate(info):
        table.rows[i].cells[0].text = k
        table.rows[i].cells[1].text = v
        for cell in table.rows[i].cells:
            for p in cell.paragraphs:
                set_para_font(p, 11, cell == table.rows[i].cells[0])
    
    # 签字区
    doc.add_paragraph()
    p1 = doc.add_paragraph('主讲人签字：\t\t\t日期：2026年5月7日')
    set_para_font(p1, 12)
    p1.alignment = WD_ALIGN_PARAGRAPH.LEFT
    
    p2 = doc.add_paragraph('记录人签字：\t\t\t日期：2026年5月7日')
    set_para_font(p2, 12)
    
    doc.save(output)
    print('[OK] 051-文件宣贯记录.docx 已生成')

def generate_052():
    """生成HYXM-AQSC-052-三违专项排查整治实施方案.docx"""
    output = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-052-三违专项排查整治实施方案.docx'
    
    doc = Document()
    
    # 标题
    title = doc.add_heading('梧桐樾府项目"三违"行为专项排查整治实施方案', 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(title.runs[0], 16, True)
    
    # 编制依据
    doc.add_heading('一、编制依据', 2)
    basis = [
        '1. 中铁置业《关于立即组织开展"三违"行为专项排查整治的通知》（2026年4月22日）',
        '2. 中铁置业《关于加强房建项目施工风险防范工作的通知》（2026年4月18日）',
        '3. 《中华人民共和国安全生产法》',
        '4. 《建设工程安全生产管理条例》',
        '5. 项目安全生产管理制度体系文件'
    ]
    for item in basis:
        p = doc.add_paragraph(item)
        set_para_font(p, 12)
    
    # 组织机构
    doc.add_heading('二、组织机构与职责', 2)
    p_org = doc.add_paragraph('组长：李金良（代建方项目经理）\n副组长：庞小强（施工总承包项目经理）、陈军锋（监理单位项目总监）\n成员：吴明乐、吴华兵、樊兆松、张宽、任强、贾高等')
    set_para_font(p_org, 12)
    
    # 排查结果
    doc.add_heading('三、排查结果（2026年5月）', 2)
    
    table = doc.add_table(rows=5, cols=6)
    table.style = 'Table Grid'
    add_table_border(table)
    
    headers = ['序号', '检查部位', '隐患描述', '责任人', '处理情况', '整改情况']
    for i, h in enumerate(headers):
        table.rows[0].cells[i].text = h
        for p in table.rows[0].cells[i].paragraphs:
            set_para_font(p, 11, True)
    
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
                set_para_font(p, 10)
    
    # 整改措施
    doc.add_heading('四、整改措施', 2)
    measures = [
        '1. 对责任人殷乐意（主管工长）进行批评教育',
        '2. 召开班前会，加强工人安全教育',
        '3. 立即添加灭火器、挂设警示牌',
        '4. 加强日常安全巡查，加大处罚考核力度'
    ]
    for item in measures:
        p = doc.add_paragraph(item)
        set_para_font(p, 12)
    
    # 长效管控机制
    doc.add_heading('五、长效管控机制与防范措施', 2)
    prevention = [
        '1. 加强日常安全巡查：代建、监理、施工联合开展每日安全巡查',
        '2. 加强工人日常安全教育：坚持班前会制度',
        '3. 加大处罚考核力度：对违反安全规定的行为严格处罚',
        '4. 完善安全防护设施：定期检查临边防护、消防设施',
        '5. 强化责任落实：明确各级管理人员安全职责'
    ]
    for item in prevention:
        p = doc.add_paragraph(item)
        set_para_font(p, 12)
    
    # 落款
    doc.add_paragraph()
    p_sig = doc.add_paragraph('编制人：吴华兵\n审批人：李金良\n日期：2026年5月7日')
    set_para_font(p_sig, 12)
    p_sig.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    
    doc.save(output)
    print('[OK] 052-三违专项排查整治实施方案.docx 已生成')

def generate_053():
    """生成HYXM-AQSC-053-三违排查检查清单.docx"""
    output = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-053-三违排查检查清单.docx'
    
    doc = Document()
    
    # 标题
    title = doc.add_heading('"三违"行为排查检查清单', 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(title.runs[0], 16, True)
    
    # 项目信息
    p_proj = doc.add_paragraph('项目名称：西安鄠邑区梧桐樾府项目\n排查日期：2026年5月1日至2026年5月7日')
    set_para_font(p_proj, 12)
    
    # 实际排查结果表格
    doc.add_heading('实际排查结果', 2)
    
    table = doc.add_table(rows=5, cols=7)
    table.style = 'Table Grid'
    add_table_border(table)
    
    headers = ['序号', '违章类型', '隐患描述', '检查部位', '责任人', '整改措施', '整改情况']
    for i, h in enumerate(headers):
        table.rows[0].cells[i].text = h
        for p in table.rows[0].cells[i].paragraphs:
            set_para_font(p, 10, True)
    
    data = [
        ('1', '违章作业', '临边作业安全措施落实不到位', '2号楼', '殷乐意', '批评教育，加强巡查', '已整改'),
        ('2', '违章作业', '未正确佩戴安全帽', '5号楼', '殷乐意', '现场安全教育', '已整改'),
        ('3', '违章作业', '作业面未配备灭火器、未挂设警示牌', '1号楼', '殷乐意', '添加灭火器，挂设警示牌', '已整改')
    ]
    
    for i, row_data in enumerate(data):
        row = table.rows[i+1]
        for j, val in enumerate(row_data):
            row.cells[j].text = val
            for p in row.cells[j].paragraphs:
                set_para_font(p, 9)
    
    # 签字区
    doc.add_paragraph()
    p_check = doc.add_paragraph('检查人：李金良\t\t日期：2026年5月7日')
    set_para_font(p_check, 12)
    
    p_accompany = doc.add_paragraph('陪同人：殷乐意\t\t日期：2026年5月7日')
    set_para_font(p_accompany, 12)
    
    doc.save(output)
    print('[OK] 053-三违排查检查清单.docx 已生成')

def generate_054():
    """生成HYXM-AQSC-054-三违问题整改台账.docx"""
    output = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实\HYXM-AQSC-054-三违问题整改台账.docx'
    
    doc = Document()
    
    # 标题
    title = doc.add_heading('"三违"问题整改台账', 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(title.runs[0], 16, True)
    
    # 项目信息
    p_proj = doc.add_paragraph('项目名称：西安鄠邑区梧桐樾府项目（梧桐苑）')
    set_para_font(p_proj, 12)
    
    # 整改台账表格
    table = doc.add_table(rows=5, cols=11)
    table.style = 'Table Grid'
    add_table_border(table)
    
    headers = ['编号', '发现日期', '检查部位', '隐患描述', '责任人', '处罚情况', '整改措施', '整改期限', '整改完成情况', '复查人', '复查日期']
    for i, h in enumerate(headers):
        table.rows[0].cells[i].text = h
        for p in table.rows[0].cells[i].paragraphs:
            set_para_font(p, 9, True)
    
    records = [
        ['HYXM-AQSC-054-001', '2026.05.01', '2号楼', '临边作业安全措施落实不到位', '殷乐意', '批评教育', '加强巡查，班前会教育', '2026.05.02', '已整改', '李金良', '2026.05.03'],
        ['HYXM-AQSC-054-002', '2026.05.03', '5号楼', '未正确佩戴安全帽', '殷乐意', '批评教育', '现场安全教育', '2026.05.03', '已整改', '李金良', '2026.05.04'],
        ['HYXM-AQSC-054-003', '2026.05.05', '1号楼', '作业面未配备灭火器、未挂设警示牌', '殷乐意', '批评教育', '添加灭火器，挂设警示牌', '2026.05.05', '已整改', '李金良', '2026.05.06']
    ]
    
    for i, record in enumerate(records):
        row = table.rows[i+1]
        for j, val in enumerate(record):
            row.cells[j].text = val
            for p in row.cells[j].paragraphs:
                set_para_font(p, 8)
    
    doc.save(output)
    print('[OK] 054-三违问题整改台账.docx 已生成')

def main():
    print('=' * 60)
    print('重新生成三违专项整治四个文件')
    print('=' * 60)
    
    # 确保输出目录存在
    out_dir = r'C:\Users\19586\Desktop\鄠邑项目考核资料\安全管理行为考核资料（附表5）\4、安全培训\上级文件贯彻落实'
    if not os.path.exists(out_dir):
        os.makedirs(out_dir)
    
    generate_051()
    generate_052()
    generate_053()
    generate_054()
    
    print('=' * 60)
    print('完成！已重新生成4个文件：')
    print('  1. HYXM-AQSC-051-文件宣贯记录.docx')
    print('  2. HYXM-AQSC-052-三违专项排查整治实施方案.docx')
    print('  3. HYXM-AQSC-053-三违排查检查清单.docx')
    print('  4. HYXM-AQSC-054-三违问题整改台账.docx')
    print('=' * 60)

if __name__ == '__main__':
    main()
