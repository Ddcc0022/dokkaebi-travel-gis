# -*- coding: utf-8 -*-
"""Cong cu dung giao dien Form chuyen nghiep tren MS Access qua COM."""
from common import (
    CM, FONT, acForm, acSaveYes, acDetail,
    acLabel, acRectangle, acLine, acImage, acCommandButton,
    acCheckBox, acTextBox, acListBox, acComboBox, acSubform,
    C_PRIMARY, C_PRIMARY2, C_ACCENT, C_GREEN, C_RED, C_GRAY,
    C_BG, C_WHITE, C_TEXT, C_BORDER, C_LIGHT,
    vba_unicode, wire_events, get_section,
)


def tw(cm_val):
    return int(round(cm_val * CM))


def col_twips(widths_cm):
    return ";".join(str(tw(c)) for c in widths_cm)


def _esc_amp(text):
    if not isinstance(text, str) or "&" not in text:
        return text
    return text.replace("&&", "\x00").replace("&", "&&").replace("\x00", "&&")


class FormBuilder:
    def __init__(self, app, name, caption, w_cm, h_cm, record_source="",
                 popup=False, modal=False, default_view=0,
                 allow_add=True, allow_del=True, allow_edit=True, scroll=3):
        self.app = app
        self.name = name
        self.w_cm = w_cm
        self.h_cm = h_cm
        self.has_close_btn = False
        self.is_bound = bool(record_source)

        f = app.CreateForm()
        self.f = f
        self.tmp_name = f.Name

        f.Caption = caption
        if record_source:
            f.RecordSource = record_source
        f.DefaultView = default_view
        f.Width = tw(w_cm)
        sec = get_section(f, acDetail)
        sec.Height = tw(h_cm)
        sec.BackColor = C_WHITE if default_view == 2 else C_BG

        f.AutoCenter = True
        f.DividingLines = False
        f.AllowAdditions = allow_add
        f.AllowDeletions = allow_del
        f.AllowEdits = allow_edit

        if default_view == 2:
            # Datasheet subform
            f.RecordSelectors = True
            f.NavigationButtons = True
            f.ScrollBars = 3
        else:
            f.RecordSelectors = False
            f.NavigationButtons = False
            f.ScrollBars = scroll
            f.PopUp = False
            f.Modal = False
            f.BorderStyle = 2

    def rect(self, x, y, w, h, bg=C_WHITE, border=C_BORDER, border_style=1, back_style=1, name=None):
        c = self.app.CreateControl(self.tmp_name, acRectangle, acDetail, "", "", tw(x), tw(y), tw(w), tw(h))
        c.BackStyle = back_style
        c.BackColor = bg
        c.BorderStyle = border_style
        c.BorderColor = border
        c.SpecialEffect = 0
        if name:
            c.Name = name
        return c

    def header(self, title, subtitle="", close_btn=True, close_caption="✕ Đóng", logo_path=None):
        hh = 1.42 if subtitle else 1.22
        self.rect(0, 0, self.w_cm, hh, bg=C_PRIMARY, border=C_PRIMARY)
        self.rect(0, hh, self.w_cm, 0.08, bg=C_ACCENT, border=C_ACCENT)
        lx = 0.45
        if logo_path:
            self.image("imgHeaderLogo", 0.35, 0.16, 1.08, 1.08, logo_path)
            lx = 1.62
        bw = 2.6 if close_btn else 0.3
        self.label(lx, 0.14 if subtitle else 0.25, self.w_cm - lx - bw - 0.3, 0.68,
                   title, size=13, bold=True, color=C_WHITE, name="lblFormTitle")
        if subtitle:
            self.label(lx, 0.82, self.w_cm - lx - bw - 0.3, 0.48,
                       subtitle, size=9, bold=False, color=C_LIGHT, name="lblFormSub")
        if close_btn:
            self.button("cmdDong", self.w_cm - 2.55, (hh - 0.76) / 2, 2.2, 0.76,
                        close_caption, bg=C_RED, size=9)
            self.has_close_btn = True

    def card(self, x, y, w, h, title="", accent=C_PRIMARY, bg=C_WHITE, name=None):
        r = self.rect(x, y, w, h, bg=bg, border=C_BORDER, name=name)
        if title:
            self.label(x + 0.3, y + 0.16, w - 0.6, 0.52, title, size=10, bold=True, color=accent)
            self.rect(x + 0.3, y + 0.70, w - 0.6, 0.04, bg=C_PRIMARY2, border=C_PRIMARY2)
        return r

    def label(self, x, y, w, h, text, size=9, bold=False, color=C_TEXT, align=1, name=None, bg=None, parent=""):
        c = self.app.CreateControl(self.tmp_name, acLabel, acDetail, parent, "", tw(x), tw(y), tw(w), tw(h))
        c.Caption = _esc_amp(text)
        c.FontName = FONT
        c.FontSize = size
        c.FontWeight = 700 if bold else 400
        c.ForeColor = color
        c.TextAlign = align
        if bg is None:
            c.BackStyle = 0
        else:
            c.BackStyle = 1
            c.BackColor = bg
        if name:
            c.Name = name
        return c

    def textbox(self, name, x, y, w, h=0.68, source="", label="", lw=3.0,
                fmt="", default="", locked=False, enabled=True, align=1,
                input_mask="", scroll=False, col_width=None, bold=False, fg=C_TEXT, bg=None):
        if label and lw > 0:
            tx_x, tx_w = x + lw, w - lw
        else:
            tx_x, tx_w = x, w
        c = self.app.CreateControl(self.tmp_name, acTextBox, acDetail, "", "" if source is None else source, tw(tx_x), tw(y), tw(tx_w), tw(h))
        c.Name = name
        c.FontName = FONT
        c.FontSize = 9
        c.FontWeight = 700 if bold else 400
        c.ForeColor = fg
        c.BackColor = bg if bg is not None else (C_LIGHT if locked else C_WHITE)
        c.BorderStyle = 1
        c.BorderColor = C_BORDER
        c.SpecialEffect = 0
        c.TextAlign = align
        c.TopMargin = 35
        c.LeftMargin = 65
        c.RightMargin = 55
        c.Locked = locked
        c.Enabled = enabled
        if fmt:
            c.Format = fmt
        if default != "":
            c.DefaultValue = default
        if input_mask:
            c.InputMask = input_mask
        if scroll:
            c.ScrollBars = 2
            c.EnterKeyBehavior = True
        if col_width is not None:
            c.ColumnWidth = tw(col_width)
        if label:
            if lw > 0:
                self.label(x, y + 0.1, lw - 0.12, h - 0.1, label, size=9, color=C_TEXT, parent=name)
            else:
                self.label(x, y, 1.0, 0.4, label, size=9, color=C_TEXT, parent=name)
        return c

    def combo(self, name, x, y, w, h=0.68, source="", row_source="", row_type="Table/Query",
              col_count=2, widths_cm=None, bound_col=1, limit_to_list=True,
              label="", lw=3.0, default="", locked=False, col_width=None):
        if label and lw > 0:
            cb_x, cb_w = x + lw, w - lw
        else:
            cb_x, cb_w = x, w
        c = self.app.CreateControl(self.tmp_name, acComboBox, acDetail, "", source, tw(cb_x), tw(y), tw(cb_w), tw(h))
        c.Name = name
        c.FontName = FONT
        c.FontSize = 9
        c.ForeColor = C_TEXT
        c.BackColor = C_LIGHT if locked else C_WHITE
        c.BorderStyle = 1
        c.BorderColor = C_BORDER
        c.SpecialEffect = 0
        c.TopMargin = 35
        c.LeftMargin = 55
        c.RowSourceType = row_type
        if row_source:
            c.RowSource = row_source
        c.ColumnCount = col_count
        c.BoundColumn = bound_col
        c.LimitToList = limit_to_list
        c.Locked = locked
        if widths_cm:
            c.ColumnWidths = col_twips(widths_cm)
            tot = sum(widths_cm)
            if tot > cb_w:
                c.ListWidth = tw(tot + 0.4)
            else:
                c.ListWidth = 0
        else:
            c.ListWidth = 0
        if default != "":
            c.DefaultValue = default
        if col_width is not None:
            c.ColumnWidth = tw(col_width)
        if label:
            if lw > 0:
                self.label(x, y + 0.1, lw - 0.12, h - 0.1, label, size=9, color=C_TEXT, parent=name)
            else:
                self.label(x, y, 1.0, 0.4, label, size=9, color=C_TEXT, parent=name)
        return c

    def checkbox(self, name, x, y, w, h=0.6, source="", label="", col_width=None):
        c = self.app.CreateControl(self.tmp_name, acCheckBox, acDetail, "", source, tw(x), tw(y + 0.12), tw(0.5), tw(0.45))
        c.Name = name
        c.SpecialEffect = 0
        if col_width is not None:
            c.ColumnWidth = tw(col_width)
        if label:
            self.label(x + 0.55, y + 0.08, max(0.5, w - 0.55), h, label, size=9, color=C_TEXT, parent=name)
        return c

    def listbox(self, name, x, y, w, h, row_source="", row_type="Table/Query",
                col_count=3, widths_cm=None, bound_col=1, heads=True):
        c = self.app.CreateControl(self.tmp_name, acListBox, acDetail, "", "", tw(x), tw(y), tw(w), tw(h))
        c.Name = name
        c.FontName = FONT
        c.FontSize = 9
        c.ForeColor = C_TEXT
        c.BackColor = C_WHITE
        c.BorderStyle = 1
        c.BorderColor = C_BORDER
        c.SpecialEffect = 0
        c.RowSourceType = row_type
        if row_source:
            c.RowSource = row_source
        c.ColumnCount = col_count
        c.BoundColumn = bound_col
        c.ColumnHeads = heads
        if widths_cm:
            c.ColumnWidths = col_twips(widths_cm)
        return c

    def button(self, name, x, y, w, h=0.78, caption="", bg=C_PRIMARY, fg=C_WHITE, size=9, bold=True):
        c = self.app.CreateControl(self.tmp_name, acCommandButton, acDetail, "", "", tw(x), tw(y), tw(w), tw(h))
        c.Name = name
        c.Caption = _esc_amp(caption)
        c.FontName = FONT
        c.FontSize = size
        c.FontWeight = 600 if bold else 400
        c.BackStyle = 1
        c.BackColor = bg
        c.ForeColor = fg
        c.BorderStyle = 1
        c.BorderColor = bg
        c.Gradient = 0
        c.CursorOnHover = 1
        return c

    def image(self, name, x, y, w, h, path, size_mode=3):
        c = self.app.CreateControl(self.tmp_name, acImage, acDetail, "", "", tw(x), tw(y), tw(w), tw(h))
        c.Name = name
        c.PictureType = 0  # Embedded inside .accdb
        c.SizeMode = size_mode
        c.BorderStyle = 0
        c.BackStyle = 0
        c.Picture = path
        return c

    def subform(self, name, x, y, w, h, source_obj, master="", child=""):
        c = self.app.CreateControl(self.tmp_name, acSubform, acDetail, "", "", tw(x), tw(y), tw(w), tw(h))
        c.Name = name
        c.SourceObject = source_obj
        c.BorderStyle = 1
        c.BorderColor = C_BORDER
        c.SpecialEffect = 0
        if master:
            c.LinkMasterFields = master
            c.LinkChildFields = child or master
        return c

    def finish(self, code=""):
        extra = []
        if self.has_close_btn and "Sub cmdDong_Click" not in code:
            if self.is_bound:
                extra.append("Private Sub cmdDong_Click()\n    On Error Resume Next\n    If Me.Dirty Then Me.Dirty = False\n    If Err.Number <> 0 Then Me.Undo\n    Err.Clear\n    DoCmd.Close acForm, Me.Name\n    LamMoiMenu\nEnd Sub")
            else:
                extra.append("Private Sub cmdDong_Click()\n    DoCmd.Close acForm, Me.Name\n    LamMoiMenu\nEnd Sub")
        if self.is_bound and "Sub Form_Error" not in code:
            extra.append("Private Sub Form_Error(DataErr As Integer, Response As Integer)\n    Response = XuLyLoiDuLieu(DataErr)\nEnd Sub")
        full_code = (code.strip() + "\n\n" + "\n\n".join(extra)).strip()
        if full_code:
            if not full_code.startswith("Option"):
                full_code = "Option Compare Database\nOption Explicit\n\n" + full_code
            self.f.HasModule = True
            mod = self.f.Module
            if mod.CountOfLines > 0:
                mod.DeleteLines(1, mod.CountOfLines)
            mod.InsertText(vba_unicode(full_code))
            wire_events(self.f, full_code)
        tmp = self.tmp_name
        self.app.DoCmd.Close(acForm, tmp, acSaveYes)
        self.app.DoCmd.Rename(self.name, acForm, tmp)
