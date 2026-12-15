Attribute VB_Name = "modEitoChange"
'==============================================================
' EITO 教務主任アシスト Pro ― コマ交換・承認・取消・復元
' 基本時間割（08）は書き換えない。すべて 12 日課変更 に行を足すか、
' 状態（案／承認／取消）を変えるだけ。行は消さないので履歴が残る。
' 状態：Excel 実機での実行は未検証。
'==============================================================
Option Explicit

'--- 12 のシミュレーターに交換元・交換先を入れて判定を読む
Private Function SimJudge(ByVal cid As String, ByVal dow1 As String, ByVal p1 As Long, _
                          ByVal dow2 As String, ByVal p2 As Long) As String
    Dim ws As Worksheet
    Set ws = SheetByNo("12")
    ws.Range("AE5").Value = cid
    ws.Range("AE6").Value = dow1
    ws.Range("AE7").Value = p1
    ws.Range("AE8").Value = dow2
    ws.Range("AE9").Value = p2
    ws.Calculate
    SimJudge = CStr(ws.Range("AE13").Value)
End Function

Private Function SimOK(ByVal judge As String) As Boolean
    SimOK = (InStr(judge, "交換できます") > 0)
End Function

'--- シミュレーターの出力（AD19:AM20 の2行）を 12 に登録
Private Sub RegisterSimRows(ByVal state As String, ByVal plan As String, ByVal memo As String, _
                            Optional ByVal user As String = "")
    Dim ws As Worksheet, r As Long, vals(0 To 8) As Variant, i As Long
    Set ws = SheetByNo("12")
    For r = 19 To 20
        If Len(CStr(ws.Cells(r, 30).Value)) = 0 Then
            Err.Raise vbObjectError + 520, "EITO", "交換の行が作れません（学級・曜日・校時を確かめてください）。"
        End If
        For i = 0 To 8
            vals(i) = ws.Cells(r, 30 + i).Value   ' AD～AL
        Next i
        AddChange vals, state, plan, memo, user
    Next r
End Sub

'==============================================================
' ボタン：シミュレーターの内容で交換を登録（12 の AE5～AE9 を入力してから）
'==============================================================
Public Sub Pro_交換を登録()
    Dim st As AppState, ws As Worksheet, judge As String, ans As VbMsgBoxResult
    st = BeginWork("コマ交換を登録しています")
    On Error GoTo Fail
    Set ws = SheetByNo("12")
    ws.Calculate
    judge = CStr(ws.Range("AE13").Value)
    If Len(judge) = 0 Or judge = "同じコマです" Then
        Err.Raise vbObjectError + 521, "EITO", "交換元と交換先を 12 の AE5～AE9 に入れてください。"
    End If
    ans = AskRegister(judge)
    If ans = vbCancel Then GoTo Done
    RegisterSimRows IIf(ans = vbYes, "承認", "案"), "", "コマ交換"
    Application.Calculate
    Record "コマ交換", ws.Range("AE5").Value & " " & ws.Range("AE6").Value & ws.Range("AE7").Value & "⇔" & _
           ws.Range("AE8").Value & ws.Range("AE9").Value & "（" & IIf(ans = vbYes, "承認", "案") & "）"
Done:
    EndWork st
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub

'==============================================================
' ボタン：21 学級別週間日課 で2つのコマを選んで交換
'   Ctrl を押しながら2つのセル（B8:G14 の中）を選んでから実行
'==============================================================
Public Sub Pro_選択したコマを交換()
    Dim st As AppState, ws21 As Worksheet, cells2(1 To 2) As Range
    Dim a As Range, c As Range, n As Long, cid As String, judge As String, ans As VbMsgBoxResult
    Dim d1 As Long, p1 As Long, d2 As Long, p2 As Long, dows As Range
    Set ws21 = SheetByNo("21")
    If Not ActiveSheet Is ws21 Then
        MsgBox "21 学級別週間日課 で、交換したい2つのコマを Ctrl を押しながら選んでから実行してください。", vbInformation, "EITO"
        Exit Sub
    End If
    For Each a In Selection.Areas
        For Each c In a.Cells
            n = n + 1
            If n <= 2 Then Set cells2(n) = c
        Next c
    Next a
    If n <> 2 Then
        MsgBox "コマを2つだけ選んでください（今は " & n & " セル）。", vbInformation, "EITO"
        Exit Sub
    End If
    For n = 1 To 2
        If Intersect(cells2(n), ws21.Range("B8:G14")) Is Nothing Then
            MsgBox "日課表の中（B8:G14）のコマを選んでください。", vbInformation, "EITO"
            Exit Sub
        End If
    Next n
    cid = CStr(NR("V21_C").Value)
    Set dows = NR("DOW_LIST")
    d1 = cells2(1).Column - 1: p1 = cells2(1).Row - 7
    d2 = cells2(2).Column - 1: p2 = cells2(2).Row - 7

    st = BeginWork("交換を判定しています")
    On Error GoTo Fail
    judge = SimJudge(cid, CStr(dows.Cells(d1, 1).Value), p1, CStr(dows.Cells(d2, 1).Value), p2)
    EndWork st
    ans = AskRegister(judge)
    If ans = vbCancel Then Exit Sub
    st = BeginWork("交換を登録しています")
    RegisterSimRows IIf(ans = vbYes, "承認", "案"), "", "コマ交換"
    Application.Calculate
    Record "コマ交換", cid & " " & dows.Cells(d1, 1).Value & p1 & "⇔" & dows.Cells(d2, 1).Value & p2 & "（" & IIf(ans = vbYes, "承認", "案") & "）"
    EndWork st
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub

Private Function AskRegister(ByVal judge As String) As VbMsgBoxResult
    Dim msg As String
    msg = "判定：" & vbCrLf & judge & vbCrLf & vbCrLf
    If SimOK(judge) Then
        msg = msg & "［はい］承認として登録（すぐ確定日課に反映）" & vbCrLf & _
                    "［いいえ］案として登録（プレビューで確かめてから承認）" & vbCrLf & "［キャンセル］登録しない"
        AskRegister = MsgBox(msg, vbYesNoCancel + vbQuestion, "EITO コマ交換")
    Else
        msg = msg & "重複・不在が起きるため、承認では登録しません。" & vbCrLf & _
                    "［OK］案として登録（あとで直す）　［キャンセル］登録しない"
        If MsgBox(msg, vbOKCancel + vbExclamation, "EITO コマ交換") = vbOK Then
            AskRegister = vbNo
        Else
            AskRegister = vbCancel
        End If
    End If
End Function

'==============================================================
' ボタン：12 で選んだ行の状態を変える（行は消さない）
'==============================================================
Public Sub Pro_選択行を承認()
    ChangeSelectedState "承認", "案"
End Sub

Public Sub Pro_選択行を取消()
    ChangeSelectedState "取消", "案,承認"
End Sub

' 取消にした行を「案」に戻す（もう一度プレビューで確かめてから承認する）
Public Sub Pro_選択行を復元()
    ChangeSelectedState "案", "取消"
End Sub

Private Sub ChangeSelectedState(ByVal newState As String, ByVal fromStates As String)
    Dim st As AppState, ws As Worksheet, a As Range, r As Long, n As Long, done As Long
    Dim seen As Object, list As String
    Set ws = SheetByNo("12")
    If Not ActiveSheet Is ws Then
        MsgBox "12 日課変更・コマ交換 で、対象の行（どの列でも可）を選んでから実行してください。", vbInformation, "EITO"
        Exit Sub
    End If
    Set seen = CreateObject("Scripting.Dictionary")
    st = BeginWork("状態を変えています")
    On Error GoTo Fail
    For Each a In Selection.Areas
        For r = a.Row To a.Row + a.Rows.Count - 1
            If r >= CH_FIRST And r <= CH_LAST And Not seen.Exists(r) Then
                seen.Add r, True
                n = n + 1
                If InStr("," & fromStates & ",", "," & CStr(ws.Cells(r, 12).Value) & ",") > 0 Then
                    ws.Cells(r, 12).Value = newState
                    done = done + 1
                    list = list & " No" & ws.Cells(r, 1).Value
                End If
            End If
        Next r
    Next a
    Application.Calculate
    If done > 0 Then Record "状態を「" & newState & "」に", Trim$(list)
    EndWork st
    MsgBox done & " 行を「" & newState & "」にしました（選んだ行 " & n & "）。", vbInformation, "EITO"
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub
