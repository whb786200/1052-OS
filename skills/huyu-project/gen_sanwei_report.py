#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成"三违"专项排查整治报告
"""

from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
import os

def set_heading_style(heading, size, bold=True, alignment=WD_ALIGN_PARAGRAPH.CENTER):
    """设置标题样式"""
    heading.alignment = alignment
    run = heading.runs[0] if heading.runs else heading.add_run()
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = '宋体'
    run._element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')

def set_paragraph_style(paragraph, size=12, bold=False, alignment=WD_ALIGN_PARAGRAPH.LEFT):
    """设置段落样式"""
    paragraph.alignment = alignment
    for run in paragraph.runs:
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.name = '宋体'
        run._element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')

def add_table_border(table):
    """为表格添加边框"""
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

def generate_report():
    """生成三违专项排查整治报告"""
    doc = Document()
    
    # 设置文档默认字体
    style = doc.styles['Normal']
    style.font.name = '宋体'
    style._element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    style.font.size = Pt(12)
    
    # 标题
    title = doc.add_heading('"三违"专项排查整治报告', 0)
    set_heading_style(title, 16, True, WD_ALIGN_PARAGRAPH.CENTER)
    
    # 项目基本信息
    doc.add_heading('一、项目基本信息', 2)
    info_table = doc.add_table(rows=4, cols=2)
    info_table.style = 'Table Grid'
    add_table_border(info_table)
    
    info_data = [
        ('项目名称', '西安鄠邑区梧桐樾府（梧桐苑）项目'),
        ('建设单位', '西安秦邑置业有限公司'),
        ('代建单位', '中铁置业集团西安有限公司鄠邑项目部'),
        ('施工单位', '陕西建工集团股份有限公司')
    ]
    
    for i, (key, value) in enumerate(info_data):
        info_table.cell(i, 0).text = key
        info_table.cell(i, 1).text = value
        for cell in info_table.row_cells(i):
            for paragraph in cell.paragraphs:
                set_paragraph_style(paragraph, 11)
    
    doc.add_paragraph()
    
    # 排查时间及范围
    doc.add_heading('二、排查时间及范围', 2)
    p1 = doc.add_paragraph('排查时间：2026年5月')
    set_paragraph_style(p1, 12)
    
    p2 = doc.add_paragraph('排查范围：梧桐樾府项目1#、2#、5#楼及地下车库施工现场')
    set_paragraph_style(p2, 12)
    
    p3 = doc.add_paragraph('排查内容：重点排查违章指挥、违章作业、违反劳动纪律等"三违"行为')
    set_paragraph_style(p3, 12)
    
    doc.add_paragraph()
    
    # 三违问题明细
    doc.add_heading('三、"三违"问题明细', 2)
    
    # 创建问题明细表格
    table = doc.add_table(rows=5, cols=6)
    table.style = 'Table Grid'
    add_table_border(table)
    
    # 表头
    headers = ['序号', '检查部位', '隐患描述', '责任人及单位', '处罚/问责情况', '整改情况']
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = header
        for paragraph in cell.paragraphs:
            run = paragraph.runs[0] if paragraph.runs else paragraph.add_run()
            run.font.bold = True
            run.font.size = Pt(11)
    
    # 问题数据
    problems = [
        ('1', '2号楼', '临边作业安全措施落实不到位', '殷乐意（主管工长）', '批评教育', '已整改'),
        ('2', '5号楼', '未正确佩戴安全帽', '殷乐意（主管工长）', '批评教育', '已整改'),
        ('3', '1号楼', '作业面未配备灭火器、未挂设警示牌', '殷乐意（主管工长）', '批评教育', '已整改')
    ]
    
    for i, (seq, location, desc, person, punishment, status) in enumerate(problems):
        row = table.rows[i+1]
        row.cells[0].text = seq
        row.cells[1].text = location
        row.cells[2].text = desc
        row.cells[3].text = person
        row.cells[4].text = punishment
        row.cells[5].text = status
        
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                set_paragraph_style(paragraph, 10)
    
    doc.add_paragraph()
    
    # 问题分析
    doc.add_heading('四、问题分析', 2)
    
    p4 = doc.add_paragraph('1. 安全意识不足：部分施工人员对安全生产重要性认识不足，存在侥幸心理，未正确佩戴安全帽等个人防护用品。')
    set_paragraph_style(p4, 12)
    
    p5 = doc.add_paragraph('2. 现场管理不到位：主管工长对现场安全防护措施落实监督不够，临边作业、消防设施配备等存在疏漏。')
    set_paragraph_style(p5, 12)
    
    p6 = doc.add_paragraph('3. 安全教育培训不足：施工人员安全知识和技能掌握不全面，需要加强班前会安全教育和现场安全交底。')
    set_paragraph_style(p6, 12)
    
    doc.add_paragraph()
    
    # 整改落实情况
    doc.add_heading('五、整改落实情况', 2)
    
    p7 = doc.add_paragraph('针对排查发现的3项"三违"问题，已采取以下整改措施：')
    set_paragraph_style(p7, 12)
    
    p8 = doc.add_paragraph('1. 对责任人殷乐意（主管工长）进行批评教育，要求其加强现场安全巡查，严格落实安全防护措施。')
    set_paragraph_style(p8, 12)
    
    p9 = doc.add_paragraph('2. 召开班前会，加强工人安全教育，提高全员安全意识和自我保护能力。')
    set_paragraph_style(p9, 12)
    
    p10 = doc.add_paragraph('3. 立即添加灭火器、挂设警示牌，确保作业面消防设施齐全、警示标识清晰。')
    set_paragraph_style(p10, 12)
    
    p11 = doc.add_paragraph('4. 所有发现问题已全部整改完毕，经复查合格。')
    set_paragraph_style(p11, 12)
    
    doc.add_paragraph()
    
    # 下一步长效管控机制与防范措施
    doc.add_heading('六、下一步长效管控机制与防范措施', 2)
    
    p12 = doc.add_paragraph('1. 加强日常安全巡查：代建单位、监理单位、施工单位联合开展每日安全巡查，发现问题立即整改。')
    set_paragraph_style(p12, 12)
    
    p13 = doc.add_paragraph('2. 加强工人日常安全教育：坚持班前会制度，定期开展安全教育培训，提高全员安全意识。')
    set_paragraph_style(p13, 12)
    
    p14 = doc.add_paragraph('3. 加大处罚考核力度：对违反安全规定的行为，严格按照项目安全管理制度进行处罚，形成威慑。')
    set_paragraph_style(p14, 12)
    
    p15 = doc.add_paragraph('4. 完善安全防护设施：定期检查临边防护、消防设施、警示标识等，确保齐全有效。')
    set_paragraph_style(p15, 12)
    
    p16 = doc.add_paragraph('5. 强化责任落实：明确各级管理人员安全职责，层层压实责任，确保各项安全措施落实到位。')
    set_paragraph_style(p16, 12)
    
    doc.add_paragraph()
    
    # 落款
    doc.add_paragraph()
    p_right1 = doc.add_paragraph('代建单位：中铁置业集团西安有限公司鄠邑项目部')
    p_right1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    set_paragraph_style(p_right1, 12)
    
    p_right2 = doc.add_paragraph('报告日期：2026年5月7日')
    p_right2.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    set_paragraph_style(p_right2, 12)
    
    # 保存文档
    output_path = r'D:\鄠邑项目\整改资料\管理制度文件\三违专项排查整治报告.docx'
    output_dir = os.path.dirname(output_path)
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
    
    doc.save(output_path)
    print('报告已生成：' + output_path)

if __name__ == '__main__':
    generate_report()
