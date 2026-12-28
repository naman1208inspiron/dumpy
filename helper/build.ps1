# Compiles PhoneBridge.exe and Share.exe with the C# compiler that ships with Windows. No SDK needed.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here 'bin'
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $here 'lib\MediaDevices.dll') $out -Force
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /optimize+ /target:exe /platform:x64 "/out:$out\PhoneBridge.exe" "/r:$out\MediaDevices.dll" /r:System.Web.Extensions.dll (Join-Path $here 'PhoneBridge.cs')
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$fw = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"; $md = "$env:WINDIR\System32\WinMetadata"
& $csc /nologo /optimize+ /target:winexe /platform:x64 "/out:$out\Share.exe" "/r:$fw\System.Runtime.dll" "/r:$fw\System.Runtime.WindowsRuntime.dll" "/r:$fw\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$md\Windows.Foundation.winmd" "/r:$md\Windows.ApplicationModel.winmd" "/r:$md\Windows.Storage.winmd" /r:System.Windows.Forms.dll /r:System.Drawing.dll (Join-Path $here 'Share.cs')
exit $LASTEXITCODE
