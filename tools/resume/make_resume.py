# Builds the mechanical resume as HTML: python3 make_resume.py [web]
# then node pdf.cjs (run inside tools/resume). The web copy has no phone number.
import sys
WEB = len(sys.argv) > 1 and sys.argv[1] == 'web'
import os
PHONE = os.environ.get('PHONE', '')  # never commit the phone number; pass it when building the application copy
contact1 = 'Crofton, MD' + ('' if WEB or not PHONE else ' | ' + PHONE) + ' | <a href="mailto:ali.mcrofton@gmail.com">ali.mcrofton@gmail.com</a>'
contact2 = '<a href="https://www.linkedin.com/in/m-ali-umd">linkedin.com/in/m-ali-umd</a> | <a href="https://aliworks-umd.pages.dev">aliworks-umd.pages.dev</a>'
def entry(left_b, left_i, right, bullets, sub=None):
    h = f'<div class="row"><span><b>{left_b}</b>{(", <i>"+left_i+"</i>") if left_i else ""}</span><span>{right}</span></div>'
    if sub: h += f'<div class="row"><i>{sub[0]}</i><span>{sub[1]}</span></div>'
    return '<div class="entry">' + h + '<ul>' + ''.join(f'<li>{b}</li>' for b in bullets) + '</ul></div>'
html = f'''<!doctype html><html><head><meta charset="utf-8"><title>Muhammad Ali, Resume</title><style>
@page {{ size: Letter; margin: 0.5in 0.55in 0.45in; }}
body {{ font-family: 'Liberation Serif', 'Times New Roman', serif; font-size: 10pt; line-height: 1.12; color: #000; margin: 0; }}
a {{ color: #1155cc; text-decoration: underline; }}
h1 {{ font-size: 18pt; font-weight: normal; text-align: center; margin: 0 0 1pt; letter-spacing: 0.3pt; }}
.contact {{ text-align: center; }}
h2 {{ font-size: 13pt; font-variant: small-caps; font-weight: bold; margin: 7pt 0 2pt; padding-bottom: 1pt; border-bottom: 1.6pt solid #000; }}
.row {{ display: flex; justify-content: space-between; }}
.entry {{ margin-bottom: 5pt; }}
ul {{ margin: 1pt 0 0; padding-left: 0.42in; }}
li {{ padding-left: 0.04in; }}
li::marker {{ font-size: 8pt; }}
.skills div {{ margin: 0; }}
</style></head><body>
<h1>MUHAMMAD ALI</h1>
<div class="contact">{contact1}</div>
<div class="contact">{contact2}</div>
<h2>Education</h2>
<div class="entry">
<div class="row"><span><b>University of Maryland,</b> College Park</span><span>Expected May 2029</span></div>
<div class="row"><span>Bachelor of Science, Mechanical Engineering Track</span><span>GPA: 3.43</span></div>
<div style="margin-top:4pt"><b>Relevant Coursework</b></div>
<ul><li>Calculus III, Physics II, ENME202 (MATLAB and Python), ENES100 Introduction to Engineering Design</li></ul>
</div>
<h2>Projects</h2>
{entry("Terps Racing Baja,", "Powertrain Subteam", "Oct 2026-Present", [
 "Redesigning the CVT case after reviewing prior and current case designs, targeting tighter mounting, faster CVT access for maintenance, and a detachable two-half layout.",
 "Evaluating latch concepts (push-hook vs. opposing tension), materials, and bent vs. welded sheet metal construction."]).replace("Baja,</b>, <i>","Baja,</b> <i>")}
{entry("Terps Rockets,", "Liquids Subteam", "Oct 2026-Present", [
 "Designing an egg payload to FAR-OUT 2026-27 competition rules (1 kg minimum, rigidly secured, landing at or below 25 ft/s), targeting the 500 point payload maximum.",
 "Modified the egg holder CAD into two iterations in the same envelope, cutting material 55% (85.0 to 38.5 cm³) by replacing the solid wall with rings and struts; 3D printed a PLA prototype tuned for strength and fit (3 perimeters, 20% cubic infill)."]).replace("Rockets,</b>, <i>","Rockets,</b> <i>")}
{entry("Desktop Robotic Arm,", "Personal Project", "Nov 2026-Present", [
 "Modeled 8 parts in SolidWorks from the CADelics 6-axis arm series and assembled a 9-component, 287 mm arm using linear patterns and mirror features.",
 "Documented each part's size and volume (578 cm³ total) on an interactive 3D portfolio page with an exploded view."]).replace("Arm,</b>, <i>","Arm,</b> <i>")}
{entry("ENES100 Over Terrain Vehicle,", "Eight Person Team", "Fall 2025", [
 "Built an autonomous vehicle that navigated an obstacle course, read a duty cycle signal, detected puck magnetism, and lifted the puck with a crane.",
 "Fabricated every 3D printed part, iterating the rear wheel mounts 5 times to fix fit problems, and laser cut and drilled the chassis.",
 "Diagnosed a blocked drive motor dragging a wheel through turns, redesigned the motor mount and wheel-to-shaft connection, and traced remaining drift to unequal motor speeds."]).replace("Vehicle,</b>, <i>","Vehicle,</b> <i>")}
<h2>Work Experience</h2>
{entry("Dunkin' Donuts", None, "Crofton, MD", [
 "Promoted to shift manager after 10 months; lead a team of 10 to 11 employees, assigning stations and breaks to keep average drive-thru time under 2 minutes.",
 "Train new employees on equipment, recipes, and food safety, getting each one running a station within 4 days."], ("Part Time Shift Manager","Jun 2024-Present"))}
{entry("Sunoco Gas Station and Auto Repair Shop", None, "Gaithersburg, MD", [
 "Performed oil changes, brake and rotor jobs, tire rotations, and general maintenance on about 20 vehicles per week.",
 "Built daily fuel reconciliation reports, checking pump totals, stick readings, deliveries, and underground tank gallons against register sales."], ("Assistant Mechanic and Bookkeeper","Jun 2022-Jun 2026"))}
{entry("The Reddix Group LLC", None, "Hanover, MD", [
 "Worked directly with the President and CEO of an IT consulting firm specializing in AI, systems integration, and government technology, reviewing technical presentations, white papers, and proposals.",
 "Wrote slide-by-slide feedback on defense technology presentations for clarity and technical accuracy."], ("AI and Analytics Intern (Remote)","Oct 2024-Jan 2025"))}
<h2>Skills</h2>
<div class="skills">
<div>Engineering: SolidWorks (foundational), 3D Printing, Prototyping, Laser Cutting, Lathe, Drilling, Hand Tools, Automotive Maintenance</div>
<div>Software: MATLAB, Python, Java, JavaScript, Excel, Tableau, Microsoft Office</div>
<div>Languages: English and Urdu (fluent), Hindi and Punjabi (conversational)</div>
</div>
</body></html>'''
open(('web' if WEB else 'apply') + '.html', 'w').write(html)
