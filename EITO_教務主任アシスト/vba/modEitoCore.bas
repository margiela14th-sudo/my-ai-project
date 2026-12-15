Attribute VB_Name = "modEitoCore"
'==============================================================
' EITO 教務主任アシスト Pro ― 共通部品（安全装置・シート参照・記録）
' 対象：EITO_教務主任アシスト.xlsx を「Excel マクロ有効ブック(.xlsm)」で
'       保存し直したブック。シート名・名前の定義は .xlsx 版と同じ前提。
' 状態：Excel 実機での実行は未検証（作成環境に Excel がないため）。
'==============================================================
Option Explicit

Public Const CH_FIRST As Long = 6          ' 12 日課変更 の先頭データ行
Public Const CH_LAST As Long = 505         ' 12 日課変更 の最終行（容量 500）
Public Const LOG_FIRST As Long = 6         ' 39 授業実績データ の先頭行
Public Const LOG_LAST As Long = 20005      ' 39 授業実績データ の最終行（容量 20000）
Public Const PRO_USER As String = "自動提案(Pro)"
Public Const REC_SHEET As String = "Pro_実行記録"

' Excel の状態を保存して、処理の後に必ず元へ戻すための入れ物
Public Type AppState
    ScreenUpdating As Boolean
    EnableEvents As Boolean
    Calculation As Long
    StatusBar As Variant
End Type

'--- 処理の開始：画面更新・イベント・計算方法を保存して止める
Public Function BeginWork(Optional ByVal msg As String = "処理中…") As AppState
    Dim st As AppState
    st.ScreenUpdating = Application.ScreenUpdating
    st.EnableEvents = Application.EnableEvents
    st.Calculation = Application.Calculation
    st.StatusBar = Application.StatusBar
    Application.ScreenUpdating = False
    Application.EnableEvents = False
    Application.Calculation = xlCalculationManual
    Application.StatusBar = "EITO：" & msg
    BeginWork = st
End Function

'--- 処理の終了：保存しておいた状態に戻す（エラー時も必ず呼ぶ）
Public Sub EndWork(st As AppState)
    On Error Resume Next
    Application.Calculation = st.Calculation
    Application.EnableEvents = st.EnableEvents
    Application.ScreenUpdating = st.ScreenUpdating
    If IsEmpty(st.StatusBar) Then
        Application.StatusBar = False
    Else
        Application.StatusBar = st.StatusBar
    End If
End Sub

'--- シート番号（"12" など）からシートを探す（名前の前半が変わっても動く）
Public Function SheetByNo(ByVal no As String) As Worksheet
    Dim ws As Worksheet
    For Each ws In ThisWorkbook.Worksheets
        If Left$(ws.Name, Len(no) + 1) = no & "_" Then
            Set SheetByNo = ws
            Exit Function
        End If
    Next ws
    Err.Raise vbObjectError + 513, "EITO", "シート「" & no & "_…」が見つかりません。"
End Function

'--- 名前の定義（S_DATE など）のセル範囲
Public Function NR(ByVal nm As String) As Range
    Set NR = ThisWorkbook.Names(nm).RefersToRange
End Function

Public Function TargetDate() As Date
    TargetDate = CDate(NR("S_DATE").Value)
End Function

'--- 対象日の曜日（月～土）。12 のコマ交換シミュレーターに入れる値
Public Function TargetDow() As String
    Dim d As Long
    d = CLng(NR("S_DT").Value)
    If d < 1 Or d > 6 Then Err.Raise vbObjectError + 514, "EITO", "対象日が月～土ではありません。"
    TargetDow = CStr(NR("DOW_LIST").Cells(d, 1).Value)
End Function

Public Function UserName() As String
    Dim u As String
    u = CStr(NR("S_USER").Value)
    If Len(u) = 0 Then u = "教務主任"
    UserName = u
End Function

'--- 保護の解除と再設定（保護は誤操作防止用でパスワードなし）
Public Function UnprotectIf(ws As Worksheet) As Boolean
    UnprotectIf = ws.ProtectContents
    If UnprotectIf Then ws.Unprotect
End Function

Public Sub ReprotectIf(ws As Worksheet, ByVal wasProtected As Boolean)
    If wasProtected Then
        ws.Protect DrawingObjects:=True, Contents:=True, Scenarios:=True, _
            AllowFormattingCells:=True, AllowFormattingColumns:=True, AllowFormattingRows:=True, _
            AllowSorting:=True, AllowFiltering:=True
    End If
End Sub

'--- バックアップ：同じフォルダの「バックアップ」に日時つきでコピーを保存（原本は上書きしない）
Public Function MakeBackup(ByVal tag As String) As String
    Dim folder As String, f As String
    If Len(ThisWorkbook.Path) = 0 Then
        MakeBackup = ""
        Exit Function
    End If
    folder = ThisWorkbook.Path & Application.PathSeparator & "バックアップ"
    If Len(Dir(folder, vbDirectory)) = 0 Then MkDir folder
    f = folder & Application.PathSeparator & Format(Now, "yyyymmdd_hhnnss") & "_" & tag & "_" & ThisWorkbook.Name
    ThisWorkbook.SaveCopyAs f
    MakeBackup = f
End Function

'--- 実行記録（だれが・いつ・何をしたか）。シートがなければ作る
Public Sub Record(ByVal action As String, ByVal detail As String)
    Dim ws As Worksheet, r As Long
    On Error Resume Next
    Set ws = ThisWorkbook.Worksheets(REC_SHEET)
    On Error GoTo 0
    If ws Is Nothing Then
        Set ws = ThisWorkbook.Worksheets.Add(After:=ThisWorkbook.Worksheets(ThisWorkbook.Worksheets.Count))
        ws.Name = REC_SHEET
        ws.Range("A1:D1").Value = Array("日時", "操作者", "操作", "内容")
        ws.Range("A1:D1").Font.Bold = True
        ws.Columns("A").ColumnWidth = 18
        ws.Columns("B").ColumnWidth = 14
        ws.Columns("C").ColumnWidth = 18
        ws.Columns("D").ColumnWidth = 80
    End If
    r = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row + 1
    ws.Cells(r, 1).Value = Now
    ws.Cells(r, 1).NumberFormat = "yyyy/m/d h:mm:ss"
    ws.Cells(r, 2).Value = UserName()
    ws.Cells(r, 3).Value = action
    ws.Cells(r, 4).Value = detail
End Sub

'==============================================================
' 12 日課変更 の行の読み書き
'==============================================================

'--- 最後に使っている行（C～E のどれかに値がある最後の行）
Public Function LastChangeRow() As Long
    Dim ws As Worksheet, r As Long
    Set ws = SheetByNo("12")
    For r = CH_LAST To CH_FIRST Step -1
        If Len(CStr(ws.Cells(r, 3).Value)) > 0 Or Len(CStr(ws.Cells(r, 4).Value)) > 0 _
           Or Len(CStr(ws.Cells(r, 5).Value)) > 0 Then
            LastChangeRow = r
            Exit Function
        End If
    Next r
    LastChangeRow = CH_FIRST - 1
End Function

Public Function NextChangeNo() As Long
    Dim ws As Worksheet, v As Variant
    Set ws = SheetByNo("12")
    v = Application.Max(ws.Range(ws.Cells(CH_FIRST, 1), ws.Cells(CH_LAST, 1)))
    If IsError(v) Then v = 0
    NextChangeNo = CLng(v) + 1
End Function

'--- 変更行を1行追加する。vals は C～K（日付, 学級ID, 校時, 区分, 新教科, 新主担当, 新補助, 新教室, 新グループ）の9要素
Public Function AddChange(vals As Variant, ByVal state As String, ByVal plan As String, _
                          ByVal memo As String, Optional ByVal user As String = "") As Long
    Dim ws As Worksheet, r As Long, i As Long
    Set ws = SheetByNo("12")
    r = LastChangeRow() + 1
    If r > CH_LAST Then Err.Raise vbObjectError + 515, "EITO", "12 日課変更 の容量（500行）を超えます。古い行を整理してください。"
    ws.Cells(r, 1).Value = NextChangeNo()
    ws.Cells(r, 2).Value = Now
    ws.Cells(r, 2).NumberFormat = "yyyy/m/d h:mm"
    For i = 0 To 8
        If IsEmpty(vals(i)) Then
            ws.Cells(r, 3 + i).ClearContents
        ElseIf CStr(vals(i)) = "" Then
            ws.Cells(r, 3 + i).ClearContents
        Else
            ws.Cells(r, 3 + i).Value = vals(i)
        End If
    Next i
    ws.Cells(r, 3).NumberFormat = "yyyy/m/d"
    ws.Cells(r, 12).Value = state
    If Len(plan) > 0 Then ws.Cells(r, 13).Value = plan Else ws.Cells(r, 13).ClearContents
    ws.Cells(r, 15).Value = memo
    If Len(user) = 0 Then user = UserName()
    ws.Cells(r, 16).Value = user
    AddChange = r
End Function

'--- 入力列（A～Q）だけを詰め直す。keepFn が False を返した行を除く
'    計算列（R 以降）には触れない。
Public Sub CompactChanges(ByVal removeDate As Date, ByVal removeUser As String)
    Dim ws As Worksheet, data As Variant, outArr() As Variant
    Dim n As Long, r As Long, c As Long, k As Long, last As Long
    Set ws = SheetByNo("12")
    last = LastChangeRow()
    If last < CH_FIRST Then Exit Sub
    data = ws.Range(ws.Cells(CH_FIRST, 1), ws.Cells(last, 17)).Value
    n = UBound(data, 1)
    ReDim outArr(1 To n, 1 To 17)
    k = 0
    For r = 1 To n
        If Not IsRemovable(data, r, removeDate, removeUser) Then
            k = k + 1
            For c = 1 To 17
                outArr(k, c) = data(r, c)
            Next c
        End If
    Next r
    ws.Range(ws.Cells(CH_FIRST, 1), ws.Cells(last, 17)).ClearContents
    If k > 0 Then
        ws.Range(ws.Cells(CH_FIRST, 1), ws.Cells(CH_FIRST + k - 1, 17)).Value = outArr
    End If
End Sub

' Pro の自動提案が作った「案」の行だけを消してよい（承認・取消の行は履歴として残す）
Private Function IsRemovable(data As Variant, ByVal r As Long, ByVal d As Date, ByVal u As String) As Boolean
    IsRemovable = False
    If CStr(data(r, 12)) <> "案" Then Exit Function
    If CStr(data(r, 16)) <> u Then Exit Function
    If Not IsDate(data(r, 3)) Then Exit Function
    If CLng(CDate(data(r, 3))) <> CLng(d) Then Exit Function
    IsRemovable = True
End Function

'--- 対象日の未解決エラー・警告（01 ホームと同じ式）
Public Function DayErrors() As Long
    DayErrors = CLng(Application.WorksheetFunction.SumIfs(NR("X_NERR"), NR("X_DI"), NR("S_DT").Value))
End Function

Public Function DayWarnings() As Long
    DayWarnings = CLng(Application.WorksheetFunction.SumIfs(NR("X_NWARN"), NR("X_DI"), NR("S_DT").Value))
End Function
