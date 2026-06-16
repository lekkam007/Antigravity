import os
import re
import html
import logging
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
import requests

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_html_content(raw_html):
    """
    Cleans up the raw HTML from the feed to make it render nicely.
    Also extracts plain text summaries for sharing.
    """
    if not raw_html:
        return ""
    # Strip double nested escaped HTML if any
    content = html.unescape(raw_html)
    return content

def extract_summary(raw_html, max_length=150):
    """
    Extracts a plain text summary from HTML content.
    """
    if not raw_html:
        return ""
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', ' ', raw_html)
    # Replace multiple spaces/newlines
    text = re.sub(r'\s+', ' ', text).strip()
    # Decode HTML entities
    text = html.unescape(text)
    
    if len(text) > max_length:
        return text[:max_length-3] + "..."
    return text

def parse_release_notes(xml_data):
    """
    Parses the BigQuery Release Notes feed.
    Handles Atom feed format, extracting id, title, updated, and content.
    """
    try:
        root = ET.fromstring(xml_data)
    except ET.ParseError as e:
        logger.error(f"XML Parse Error: {e}")
        return []

    # Atom Namespace mapping
    ns = {
        'atom': 'http://www.w3.org/2005/Atom',
        'default': 'http://www.w3.org/2005/Atom' # fallback
    }

    entries = []
    
    # Try finding entry tags with namespace
    entry_elements = root.findall('.//atom:entry', ns)
    if not entry_elements:
        # Try without namespace prefixes if namespace is default or absent
        entry_elements = root.findall('.//entry') or root.findall('.//item')

    for entry in entry_elements:
        # Helper to search with namespace first, then without
        def get_child_text(tag_name):
            el = entry.find(f'atom:{tag_name}', ns)
            if el is None:
                el = entry.find(tag_name)
            return el.text if el is not None else ""

        title = get_child_text('title')
        updated = get_child_text('updated') or get_child_text('pubDate') or get_child_text('published')
        entry_id = get_child_text('id') or get_child_text('guid')
        
        # Content can sometimes be in content or summary tags, and might have a type="html" attribute
        content_el = entry.find('atom:content', ns)
        if content_el is None:
            content_el = entry.find('content')
        if content_el is None:
            content_el = entry.find('atom:summary', ns) or entry.find('summary') or entry.find('description')
            
        content_html = ""
        if content_el is not None:
            content_html = content_el.text or ""
            
        cleaned_content = clean_html_content(content_html)
        summary = extract_summary(cleaned_content)
        
        # Determine category tags based on title/content keywords
        category = "General"
        content_lower = (title + " " + cleaned_content).lower()
        if any(kw in content_lower for kw in ["new feature", "introducing", "support for", "added", "announcing"]):
            category = "Feature"
        elif any(kw in content_lower for kw in ["deprecated", "deprecation", "obsolete", "will be removed", "retired"]):
            category = "Deprecation"
        elif any(kw in content_lower for kw in ["bug fix", "resolved", "fixed", "issue where", "corrects"]):
            category = "Fix"
        elif any(kw in content_lower for kw in ["security", "vulnerability", "cve"]):
            category = "Security"
        elif any(kw in content_lower for kw in ["performance", "faster", "optimized", "improvement"]):
            category = "Performance"

        # Format date for display: "2026-06-15T00:00:00Z" -> "June 15, 2026"
        # Just raw slice is safe if date parsing is tricky
        display_date = updated
        if updated and len(updated) >= 10:
            try:
                # E.g. "2026-06-15"
                date_part = updated[:10]
                year, month, day = date_part.split('-')
                months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
                display_date = f"{months[int(month)-1]} {int(day)}, {year}"
            except Exception:
                pass

        entries.append({
            'id': entry_id,
            'title': title,
            'date': updated,
            'display_date': display_date,
            'content': cleaned_content,
            'summary': summary,
            'category': category
        })

    # Sort by date descending
    entries.sort(key=lambda x: x['date'], reverse=True)
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    try:
        # Fetch the feed with a timeout
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        releases = parse_release_notes(response.text)
        return jsonify({
            'success': True,
            'data': releases,
            'count': len(releases)
        })
    except Exception as e:
        logger.error(f"Error fetching/parsing feed: {e}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    # Bind to port 5001 or 5000
    app.run(host='0.0.0.0', port=5001, debug=True)
