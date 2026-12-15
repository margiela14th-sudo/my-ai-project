Attribute VB_Name = "modEitoNav"
'==============================================================
' EITO 教務主任アシスト Pro ― 画面移動・PDF出力・ホームのボタン配置
' 状態：Excel 実機での実行は未検証。
'==============================================================
Option Explicit

Public Sub Pro_ホームへ()
    SheetByNo("01").Activate
    ActiveSheet.Range("A1").Select
End Sub

' シート番号を入れて移動（例：13）
Public Sub Pro_シートへ移動()
    Dim s As String, ws As Worksheet, list As String
    For Each ws In ThisWorkbook.Worksheets
        If ws.Visible = xlSheetVisible And Left$(ws.Name, 1) <> "_" Then list = list & ws.Name & vbCrLf
    Next ws
    s = Trim$(InputBox("移動先のシート番号を入れてください（例：13）" & vbCrLf & vbCrLf & list, "EITO 移動"))
    If s = "" Then Exit Sub
    If Len(s) = 1 Then s = "0" & s
    On Error GoTo NotFound
    SheetByNo(s).Activate
    Exit Sub
NotFound:
    MsgBox "シート「" & s & "_…」が見つかりません。", vbExclamation, "EITO"
End Sub

' 対象日を1日進める／戻す（土日は飛ばす）
Public Sub Pro_翌日へ()
    MoveDate 1
End Sub

Public Sub Pro_前日へ()
    MoveDate -1
End Sub

Private Sub MoveDate(ByVal stepDays As Long)
    Dim d As Date
    d = TargetDate() + stepDays
    Do While Weekday(d, vbMonday) > CLng(NR("S_DAYS").Value)
        d = d + stepDays
    Loop
    NR("S_DATE").Value = d
End Sub

'==============================================================
' 印刷用シート（31～35）を PDF にする。
' 不在の理由は印刷用シートに出ない作りなので、PDF にも出ない。
'==============================================================
Public Sub Pro_PDFを出力()
    Dim st As AppState, folder As String, nos As Variant, i As Long, ws As Worksheet
    Dim f As String, made As String, d As Date
    If Len(ThisWorkbook.Path) = 0 Then
        MsgBox "先にブックを保存してください（PDF はブックと同じフォルダに作ります）。", vbExclamation, "EITO"
        Exit Sub
    End If
    If CStr(NR("S_PREVIEW").Value) <> "なし" Then
        If MsgBox("案のプレビュー中です。未確定の案が印刷されます。続けますか？", vbYesNo + vbExclamation, "EITO") <> vbYes Then Exit Sub
    End If
    d = TargetDate()
    st = BeginWork("PDF を作っています")
    On Error GoTo Fail
    Application.Calculate
    folder = ThisWorkbook.Path & Application.PathSeparator & "PDF出力"
    If Len(Dir(folder, vbDirectory)) = 0 Then MkDir folder
    nos = Array("31", "32", "33", "34", "35")
    For i = LBound(nos) To UBound(nos)
        Set ws = SheetByNo(CStr(nos(i)))
        f = folder & Application.PathSeparator & Format(d, "yyyymmdd") & "_" & ws.Name & ".pdf"
        ws.ExportAsFixedFormat Type:=xlTypePDF, Filename:=f, Quality:=xlQualityStandard, _
            IncludeDocProperties:=False, IgnorePrintAreas:=False, OpenAfterPublish:=False
        made = made & ws.Name & vbCrLf
    Next i
    Record "PDF出力", Format(d, "yyyy/m/d") & "：" & Replace(made, vbCrLf, " ")
    EndWork st
    MsgBox "PDF を作りました（" & folder & "）" & vbCrLf & vbCrLf & made, vbInformation, "EITO"
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub

' 今開いているシートだけを PDF にする
Public Sub Pro_このシートをPDF()
    Dim folder As String, f As String
    If Len(ThisWorkbook.Path) = 0 Then
        MsgBox "先にブックを保存してください。", vbExclamation, "EITO"
        Exit Sub
    End If
    folder = ThisWorkbook.Path & Application.PathSeparator & "PDF出力"
    If Len(Dir(folder, vbDirectory)) = 0 Then MkDir folder
    f = folder & Application.PathSeparator & Format(TargetDate(), "yyyymmdd") & "_" & ActiveSheet.Name & ".pdf"
    ActiveSheet.ExportAsFixedFormat Type:=xlTypePDF, Filename:=f, IgnorePrintAreas:=False, OpenAfterPublish:=False
    MsgBox "PDF を作りました：" & f, vbInformation, "EITO"
End Sub

'==============================================================
' ホーム（01）の右側に Pro 版のボタンを並べる。1回だけ実行すればよい。
' もう一度実行すると、前のボタンを消して置き直す。
'==============================================================
Public Sub Pro_ボタンを配置()
    Dim ws As Worksheet, wasP As Boolean, shp As Shape, i As Long
    Dim x As Double, y As Double, items As Variant
    Set ws = SheetByNo("01")
    wasP = UnprotectIf(ws)
    For i = ws.Shapes.Count To 1 Step -1
        If Left$(ws.Shapes(i).Name, 4) = "EITO" Then ws.Shapes(i).Delete
    Next i
    items = Array( _
        "前日へ", "Pro_前日へ", "翌日へ", "Pro_翌日へ", _
        "自動修正案（A/B/C）を作る", "Pro_自動修正案を作成", "案を採用する", "Pro_案を採用", _
        "日課を確定（39に記録）", "Pro_日課を確定", "PDF を出力（31～35）", "Pro_PDFを出力", _
        "シートへ移動", "Pro_シートへ移動")
    x = ws.Columns(16).Left: y = ws.Rows(4).Top
    For i = LBound(items) To UBound(items) Step 2
        Set shp = ws.Shapes.AddShape(msoShapeRoundedRectangle, x, y, 190, 26)
        shp.Name = "EITO_" & items(i + 1)
        shp.Fill.ForeColor.RGB = RGB(31, 56, 100)       ' 紺
        shp.Line.ForeColor.RGB = RGB(191, 144, 0)       ' 金
        shp.Line.Weight = 1.5
        With shp.TextFrame2.TextRange
            .Text = items(i)
            .Font.Size = 11
            .Font.Bold = msoTrue
            .Font.Fill.ForeColor.RGB = RGB(255, 255, 255)
        End With
        shp.TextFrame2.TextRange.ParagraphFormat.Alignment = msoAlignCenter
        shp.OnAction = items(i + 1)
        shp.Placement = xlFreeFloating
        y = y + 32
    Next i
    ReprotectIf ws, wasP
    MsgBox "ホームにボタンを置きました。12 のコマ交換・承認・取消・復元は、" & vbCrLf & _
           "表示→マクロ（Alt+F8）から実行してください。", vbInformation, "EITO"
End Sub
