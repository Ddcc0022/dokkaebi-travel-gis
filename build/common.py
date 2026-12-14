# -*- coding: utf-8 -*-
"""Helpers chung de dieu khien MS Access qua COM."""
import re, os

# ---- Access constants ----
acForm, acReport, acModule = 2, 3, 5
acSaveYes = 1
acDetail, acHeader, acFooter, acPageHeader, acPageFooter = 0, 1, 2, 3, 4
acGroupHeader1, acGroupFooter1 = 5, 6
acLabel, acRectangle, acLine, acImage, acCommandButton = 100, 101, 102, 103, 104
acCheckBox, acOptionGroup, acTextBox, acListBox, acComboBox, acSubform = 106, 107, 109, 110, 111, 112
acTabCtl, acPage = 123, 124

CM = 567  # twips / cm


def rgb(r, g, b):
    return r + g * 256 + b * 65536


def hexc(h):
    h = h.lstrip('#')
    return rgb(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


# Bang mau giao dien (Nha Trang Maritime Studio)
C_PRIMARY = hexc('0B2545')
C_PRIMARY2 = hexc('0284C7')
C_ACCENT = hexc('F59E0B')
C_GREEN = hexc('0D9488')
C_RED = hexc('E11D48')
C_GRAY = hexc('64748B')
C_BG = hexc('F1F5F9')
C_WHITE = hexc('FFFFFF')
C_TEXT = hexc('0F172A')
C_BORDER = hexc('CBD5E1')
C_LIGHT = hexc('E0F2FE')
FONT = 'Segoe UI'


# ---- Chuyen chuoi tieng Viet trong VBA thanh U("\uXXXX") ----
_str_re = re.compile(r'"((?:[^"\n]|"")*)"')


def _esc(s):
    out = []
    for ch in s:
        if ord(ch) > 127:
            out.append('\\u%04X' % ord(ch))
        else:
            out.append(ch)
    return ''.join(out)


def vba_unicode(code):
    """Moi literal chuoi chua ky tu ngoai ASCII -> U("..."). Comment chua ky tu dac biet -> bo dau."""
    lines = []
    for line in code.split('\n'):
        # tach comment (dau ' ngoai chuoi)
        in_str = False
        cut = None
        for i, ch in enumerate(line):
            if ch == '"':
                in_str = not in_str
            elif ch == "'" and not in_str:
                cut = i
                break
        body, comment = (line, '') if cut is None else (line[:cut], line[cut:])

        def rep(m):
            s = m.group(1)
            if any(ord(c) > 127 for c in s):
                return 'UVN("' + _esc(s) + '")'
            return m.group(0)
        body = _str_re.sub(rep, body)
        comment = ''.join(c if ord(c) < 128 else '?' for c in comment)
        lines.append(body + comment)
    res = '\n'.join(lines)
    bad = [c for c in res if ord(c) > 127]
    if bad:
        raise ValueError('Con ky tu non-ascii: %r' % bad[:5])
    return res


EVENT_MAP = {
    'Click': 'OnClick', 'DblClick': 'OnDblClick', 'AfterUpdate': 'AfterUpdate',
    'BeforeUpdate': 'BeforeUpdate', 'Change': 'OnChange', 'Current': 'OnCurrent',
    'Load': 'OnLoad', 'Open': 'OnOpen', 'Close': 'OnClose', 'Activate': 'OnActivate',
    'Error': 'OnError', 'AfterInsert': 'AfterInsert', 'BeforeInsert': 'BeforeInsert',
    'Timer': 'OnTimer', 'KeyDown': 'OnKeyDown', 'GotFocus': 'OnGotFocus',
    'Enter': 'OnEnter', 'Exit': 'OnExit', 'NoData': 'OnNoData', 'Format': 'OnFormat',
    'AfterDelConfirm': 'AfterDelConfirm', 'Delete': 'OnDelete', 'Unload': 'OnUnload',
}
_ev_re = re.compile(r'^\s*(?:Private|Public)?\s*Sub\s+(\w+?)_(' + '|'.join(EVENT_MAP) + r')\s*\(', re.M)


def wire_events(obj, code, is_report=False):
    """Gan [Event Procedure] cho cac thu tuc su kien co trong code."""
    for m in _ev_re.finditer(code):
        ctl, ev = m.group(1), m.group(2)
        prop = EVENT_MAP[ev]
        if ctl in ('Form', 'Report'):
            setattr(obj, prop, '[Event Procedure]')
        elif ctl.startswith('Detail') or ctl.startswith('GroupHeader') or ctl.startswith('PageHeader') or ctl.startswith('GroupFooter'):
            continue
        else:
            c = obj.Controls(ctl)
            setattr(c, prop, '[Event Procedure]')


def set_props(obj, **kw):
    for k, v in kw.items():
        try:
            setattr(obj, k, v)
        except Exception as e:
            raise RuntimeError('Khong dat duoc thuoc tinh %s=%r: %s' % (k, v, e))


def get_section(obj, idx):
    import pythoncom, win32com.client as w
    did = obj._oleobj_.GetIDsOfNames('Section')
    return w.Dispatch(obj._oleobj_.Invoke(did, 0, pythoncom.DISPATCH_PROPERTYGET, 1, idx))


def hide_access_window(app):
    """Giu cua so MS Access an/duoi day va ngoai man hinh (SW_SHOWNOACTIVATE + HWND_BOTTOM)."""
    try:
        app.Visible = False
    except Exception:
        pass
    try:
        import ctypes
        u32 = ctypes.windll.user32
        hwnd = app.hWndAccessApp()
        if hwnd:
            SW_SHOWNOACTIVATE = 4
            HWND_BOTTOM = 1
            SWP_NOSIZE = 0x0001
            SWP_NOACTIVATE = 0x0010
            SWP_HIDEWINDOW = 0x0080
            u32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
            u32.SetWindowPos(hwnd, HWND_BOTTOM, -32000, -32000, 0, 0,
                             SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW)
    except Exception:
        pass
