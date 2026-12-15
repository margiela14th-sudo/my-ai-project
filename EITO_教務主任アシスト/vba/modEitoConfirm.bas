Attribute VB_Name = "modEitoConfirm"
'==============================================================
' EITO 教務主任アシスト Pro ― 日課の確定（39 授業実績データへの記録）
' 15 全校日課 の「確定日課リスト」（20～299行、A～G 列）を値で 39 に追記する。
' 同じ日付の古い記録は置き換える（二重計上しない）。実行前にバックアップを作る。
' 状態：Excel 実機での実行は未検証。
'==============================================================
Option Explicit

Private Const LIST_FIRST As Long = 20
Private Const LIST_LAST As Long = 299   ' 学級 40 × 7 校時

Public Sub Pro_日課を確定()
    Dim st As AppState, ws15 As Worksheet, ws39 As Worksheet
    Dim d As Date, nErr As Long, bak As String, msg As String
    Dim src As Variant, old As Variant, outArr() As Variant
    Dim r As Long, c As Long, k As Long, lastOld As Long, nNew As Long, nOld As Long, nRemoved As Long

    d = TargetDate()
    If CStr(NR("S_PREVIEW").Value) <> "なし" Then
        MsgBox "案のプレビュー中です。01 ホームの「案のプレビュー」を「なし」に戻してから確定してください。", vbExclamation, "EITO"
        Exit Sub
    End If
    Application.Calculate
    nErr = DayErrors()
    msg = Format(d, "m月d日") & " の日課を確定し、39 授業実績データに記録します。"
    If nErr > 0 Then
        msg = msg & vbCrLf & vbCrLf & "× 未解決の重大エラーが " & nErr & " 件あります。" & vbCrLf & _
              "エラーが残ったまま確定すると、実績もそのまま記録されます。続けますか？"
        If MsgBox(msg, vbYesNo + vbExclamation + vbDefaultButton2, "EITO 日課の確定") <> vbYes Then Exit Sub
    Else
        If MsgBox(msg & vbCrLf & "（同じ日の古い記録は置き換えます）", vbOKCancel + vbQuestion, "EITO 日課の確定") <> vbOK Then Exit Sub
    End If

    st = BeginWork("日課を確定しています")
    On Error GoTo Fail
    bak = MakeBackup("確定前")
    Set ws15 = SheetByNo("15")
    Set ws39 = SheetByNo("39")
    src = ws15.Range(ws15.Cells(LIST_FIRST, 1), ws15.Cells(LIST_LAST, 7)).Value

    lastOld = ws39.Cells(LOG_LAST, 1).End(xlUp).Row
    If lastOld < LOG_FIRST Then lastOld = LOG_FIRST - 1
    nOld = lastOld - LOG_FIRST + 1

    ReDim outArr(1 To nOld + (LIST_LAST - LIST_FIRST + 1), 1 To 8)
    k = 0
    If nOld > 0 Then
        old = ws39.Range(ws39.Cells(LOG_FIRST, 1), ws39.Cells(lastOld, 8)).Value
        For r = 1 To nOld
            If IsDate(old(r, 1)) Then
                If CLng(CDate(old(r, 1))) = CLng(d) Then
                    nRemoved = nRemoved + 1
                    GoTo NextOld
                End If
            End If
            If Len(CStr(old(r, 1))) = 0 And Len(CStr(old(r, 2))) = 0 Then GoTo NextOld
            k = k + 1
            For c = 1 To 8
                outArr(k, c) = old(r, c)
            Next c
NextOld:
        Next r
    End If
    For r = 1 To UBound(src, 1)
        If Len(CStr(src(r, 1))) > 0 And Len(CStr(src(r, 2))) > 0 Then
            k = k + 1
            nNew = nNew + 1
            For c = 1 To 7
                outArr(k, c) = src(r, c)
            Next c
            outArr(k, 8) = Now
        End If
    Next r
    If LOG_FIRST + k - 1 > LOG_LAST Then
        Err.Raise vbObjectError + 530, "EITO", "39 授業実績データ の容量（20000行）を超えます。年度の終わりに別ファイルへ移してください。"
    End If

    If nOld > 0 Then ws39.Range(ws39.Cells(LOG_FIRST, 1), ws39.Cells(lastOld, 8)).ClearContents
    If k > 0 Then
        ws39.Range(ws39.Cells(LOG_FIRST, 1), ws39.Cells(LOG_FIRST + k - 1, 8)).Value = outArr
        ws39.Range(ws39.Cells(LOG_FIRST, 1), ws39.Cells(LOG_FIRST + k - 1, 1)).NumberFormat = "yyyy/m/d"
        ws39.Range(ws39.Cells(LOG_FIRST, 8), ws39.Cells(LOG_FIRST + k - 1, 8)).NumberFormat = "yyyy/m/d h:mm"
    End If
    Application.Calculate
    Record "日課を確定", Format(d, "yyyy/m/d") & "：" & nNew & " 行を記録（置き換え " & nRemoved & " 行、未解決エラー " & nErr & " 件）" & _
           IIf(Len(bak) > 0, "　バックアップ：" & bak, "")
    EndWork st
    MsgBox Format(d, "m月d日") & " の日課を確定しました。" & vbCrLf & _
           "記録 " & nNew & " 行（同じ日の古い記録 " & nRemoved & " 行を置き換え）" & vbCrLf & _
           IIf(Len(bak) > 0, "バックアップ：" & bak, "※ブックが未保存のためバックアップは作っていません。"), vbInformation, "EITO"
    Exit Sub
Fail:
    EndWork st
    MsgBox Err.Description, vbExclamation, "EITO"
End Sub
