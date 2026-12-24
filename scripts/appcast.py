#!/usr/bin/env python3
"""Writes the Sparkle feed (appcast.xml) for one version: what an installed app reads to
learn that a newer version exists, where to download it and how to verify it.
The notes are that version's section of CHANGELOG.md.
Usage: appcast.py <version> <min macOS> <download url> '<sign_update output>' > appcast.xml
"""
import html
import re
import sys
from email.utils import formatdate

version, min_os, url, signature = sys.argv[1:5]

notes = []
section = False
for line in open("CHANGELOG.md", encoding="utf-8"):
    if line.startswith("## "):
        section = line[3:].split()[0] == version
    elif section and line.startswith("- "):
        text = html.escape(line[2:].strip())
        notes.append("<li>%s</li>" % re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text))
if not notes:
    sys.exit("appcast: CHANGELOG.md has no notes for %s" % version)
if not re.fullmatch(r'sparkle:edSignature="[A-Za-z0-9+/=]+" length="\d+"', signature.strip()):
    sys.exit("appcast: unexpected sign_update output")

print("""<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Skills</title>
    <item>
      <title>{v}</title>
      <pubDate>{date}</pubDate>
      <sparkle:version>{v}</sparkle:version>
      <sparkle:shortVersionString>{v}</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>{min_os}</sparkle:minimumSystemVersion>
      <description><![CDATA[<ul>{notes}</ul>]]></description>
      <enclosure url="{url}" {signature} type="application/octet-stream"/>
    </item>
  </channel>
</rss>""".format(v=version, date=formatdate(usegmt=True), min_os=min_os, notes="".join(notes), url=html.escape(url, quote=True), signature=signature.strip()))
