Attribute VB_Name = "modEitoAutoFix"
'==============================================================
' EITO 教務主任アシスト Pro ― 自動修正案（A／B／C）の作成と比較
'   A案：変更最小・公平（14 自動修正提案 の推奨をそのまま）
'   B案：自習監督を優先（同じ教科の教員を使わず、空き教員の負担を軽く）
'   C案：同じ学級の中のコマ交換を優先（交換できないものは A案と同じ）
' 3案とも 12 日課変更 に「案」として登録し（案ID＝A/B/C）、
' 01 ホームの「案のプレビュー」を切り替えて重大エラー・警告の数を比べる。
' どの案も自動では承認しない。採用は「Pro_案を採用」で人が決める。
' 状態：Excel 実機での実行は未検証。
'==============================================================
Option Explicit

Private Const P_FIRST As Long = 7     ' 14 の先頭データ行
Private Const P_LAST As Long = 66     ' 14 の最終データ行（60件）

Public Sub Pro_自動修正案を作成()
    Dim st As AppState, ws14 As Worksheet, ws12 As Worksheet
    Dim d As Date, items As Variant, ids As Variant, n As Long, r As Long, i As Long
    Dim vals(0 To 8) As Variant, plan As Variant, res As String, bak As String
    Dim used As Object, nA As Long, nB As Long, nC As Long, nCswap As Long
    Dim e0 As Long, w0 As Long, prevSave As String

    d = TargetDate()
    If MsgBox(Format(d, "m月d日") & " の要調整授業について、A／B／C の3つの修正案を作ります。" & vbCrLf & _
              "（前回この機能で作った同じ日の「案」は作り直します。承認・取消の行はそのまま残ります）", _
              vbOKCancel + vbQuestion, "EITO 自動修正案") <> vbOK Then Exit Sub

    st = BeginWork("自動修正案を作っています")
    On Error GoTo Fail
    bak = MakeBackup("自動修正前")
    Set ws14 = SheetByNo("14")
    Set ws12 = SheetByNo("12")
    prevSave = CStr(NR("S_PREVIEW").Value)
    NR("S_PREVIEW").Value = "なし"
    CompactChanges d, PRO_USER
    Application.Calculate
    e0 = DayErrors(): w0 = DayWarnings()

    ' 14 の表を先に値で読む（行を足すと表が変わるため）
    items = ws14.Range(ws14.Cells(P_FIRST, 1), ws14.Cells(P_LAST, 23)).Value    ' A～W
    ids = ws14.Range(ws14.Cells(P_FIRST, 25), ws14.Cells(P_LAST, 27)).Value     ' Y～AA
    n = 0
    For r = 1 To UBound(items, 1)
        If Len(CStr(items(r, 1))) = 0 Then Exit For
        n = r
    Next r
    If n = 0 Then
        NR("S_PREVIEW").Value = prevSave
        EndWork st
        MsgBox "対象日に要調整の授業はありません。", vbInformation, "EITO"
        Exit Sub
    End If

    ' ---- A案：14 の推奨（M～U 列）そのまま
    For r = 1 To n
        If Len(CStr(items(r, 13))) > 0 Then
            For i = 0 To 8: vals(i) = items(r, 13 + i): Next i
            AddChange vals, "案", "A", "A案：" & items(r, 9), PRO_USER
            nA = nA + 1
        End If
    Next r

    ' ---- B案：自習監督を優先（補助の教員の問題なら補助を外すだけ）
    For r = 1 To n
        If Len(CStr(items(r, 13))) > 0 Then
            For i = 0 To 8: vals(i) = items(r, 13 + i): Next i
            If Len(CStr(items(r, 18))) > 0 Then          ' 主担当の差し替え（R 列）
                If Len(CStr(ids(r, 2))) > 0 Then          ' 自習監督の候補（Z 列）
                    vals(3) = "自習監督": vals(5) = ids(r, 2)
                End If
            ElseIf Len(CStr(items(r, 19))) > 0 Then      ' 補助の差し替え（S 列）
                vals(6) = "なし"
            End If
            AddChange vals, "案", "B", "B案：自習監督を優先", PRO_USER
            nB = nB + 1
        End If
    Next r

    ' ---- C案：同じ学級のコマ交換を優先
    Set used = CreateObject("Scripting.Dictionary")
    For r = 1 To n
        If Len(CStr(items(r, 14))) > 0 Then
            If TrySwap(CStr(items(r, 14)), CLng(items(r, 15)), used) Then
                nCswap = nCswap + 1
                nC = nC + 2
                GoTo NextC
            End If
        End If
        If Len(CStr(items(r, 13))) > 0 Then
            For i = 0 To 8: vals(i) = items(r, 13 + i): Next i
            AddChange vals, "案", "C", "C案：交換候補なし→A案と同じ", PRO_USER
            nC = nC + 1
        End If
NextC:
    Next r

    ' ---- 3案をプレビューで比べる
    res = "対象日：" & Format(d, "m月d日") & "　（今：重大 " & e0 & " 件／警告 " & w0 & " 件）" & vbCrLf & vbCrLf
    res = res & EvalPlan("A", nA) & vbCrLf & EvalPlan("B", nB) & vbCrLf & _
          EvalPlan("C", nC) & "（うちコマ交換 " & nCswap & " 組）" & vbCrLf
    NR("S_PREVIEW").Value = "なし"
    Application.Calculate
    Record "自動修正案を作成", Replace(res, vbCrLf, "　") & IIf(Len(bak) > 0, "　バックアップ：" & bak, "")
    EndWork st
    MsgBox res & vbCrLf & "01 ホームの「案のプレビュー」で A／B／C を切り替えて中身を確かめ、" & vbCrLf & _
           "採用する案は「Pro_案を採用」で承認してください（ほかの案は取消になります）。", vbInformation, "EITO 自動修正案"
    Exit Sub
Fail:
    On Error Resume Next
    NR("S_PREVIEW").Value = "なし"
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub

' 1つの案をプレビューして、重大エラー・警告の数を返す
Private Function EvalPlan(ByVal plan As String, ByVal nRows As Long) As String
    NR("S_PREVIEW").Value = plan
    Application.Calculate
    EvalPlan = plan & "案：変更 " & nRows & " 行 → 重大 " & DayErrors() & " 件／警告 " & DayWarnings() & " 件"
End Function

' 学級 cid の 対象日 p 校時 を、同じ学級の交換候補（12 の AD25～）の先頭と交換する
Private Function TrySwap(ByVal cid As String, ByVal p As Long, used As Object) As Boolean
    Dim ws As Worksheet, dow As String, k As Long, dow2 As String, p2 As Long, key As String
    Dim r As Long, i As Long, vals(0 To 8) As Variant
    TrySwap = False
    Set ws = SheetByNo("12")
    dow = TargetDow()
    ws.Range("AE5").Value = cid
    ws.Range("AE6").Value = dow
    ws.Range("AE7").Value = p
    ws.Calculate
    For k = 25 To 44
        If Len(CStr(ws.Cells(k, 30).Value)) = 0 Then Exit Function
        dow2 = CStr(ws.Cells(k, 31).Value)
        p2 = CLng(ws.Cells(k, 32).Value)
        key = cid & "|" & dow2 & "|" & p2
        If Not used.Exists(key) Then
            ws.Range("AE8").Value = dow2
            ws.Range("AE9").Value = p2
            ws.Calculate
            If InStr(CStr(ws.Range("AE13").Value), "交換できます") > 0 Then
                For r = 19 To 20
                    For i = 0 To 8: vals(i) = ws.Cells(r, 30 + i).Value: Next i
                    AddChange vals, "案", "C", "C案：" & dow & p & "⇔" & dow2 & p2 & " のコマ交換", PRO_USER
                Next r
                used.Add key, True
                used.Add cid & "|" & dow & "|" & p, True
                TrySwap = True
                Exit Function
            End If
        End If
    Next k
End Function

'==============================================================
' ボタン：A／B／C のどれかを採用（承認）し、残りの案を取消にする
'==============================================================
Public Sub Pro_案を採用()
    Dim st As AppState, ws As Worksheet, plan As String, d As Date, r As Long
    Dim nOk As Long, nCancel As Long, last As Long, pl As String
    plan = UCase$(Trim$(InputBox("採用する案を A・B・C で入力してください。", "EITO 案を採用", "A")))
    If plan = "" Then Exit Sub
    If plan <> "A" And plan <> "B" And plan <> "C" Then
        MsgBox "A・B・C のどれかを入力してください。", vbExclamation, "EITO"
        Exit Sub
    End If
    d = TargetDate()
    st = BeginWork(plan & "案を採用しています")
    On Error GoTo Fail
    Set ws = SheetByNo("12")
    last = LastChangeRow()
    For r = CH_FIRST To last
        If CStr(ws.Cells(r, 12).Value) = "案" And IsDate(ws.Cells(r, 3).Value) Then
            If CLng(CDate(ws.Cells(r, 3).Value)) = CLng(d) Then
                pl = CStr(ws.Cells(r, 13).Value)
                If pl = plan Then
                    ws.Cells(r, 12).Value = "承認": nOk = nOk + 1
                ElseIf (pl = "A" Or pl = "B" Or pl = "C") And CStr(ws.Cells(r, 16).Value) = PRO_USER Then
                    ws.Cells(r, 12).Value = "取消": nCancel = nCancel + 1
                End If
            End If
        End If
    Next r
    NR("S_PREVIEW").Value = "なし"
    Application.Calculate
    Record plan & "案を採用", Format(d, "yyyy/m/d") & "：承認 " & nOk & " 行、取消 " & nCancel & " 行、採用後の重大エラー " & DayErrors() & " 件"
    EndWork st
    MsgBox plan & "案を採用しました。承認 " & nOk & " 行／ほかの案を取消 " & nCancel & " 行" & vbCrLf & _
           "採用後の重大エラー：" & DayErrors() & " 件", vbInformation, "EITO"
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub
