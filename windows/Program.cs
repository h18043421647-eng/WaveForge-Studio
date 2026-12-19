using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        bool test = Array.IndexOf(args, "--smoke-test") >= 0;
        int status = test ? 1 : 0;
        ApplicationConfiguration.Initialize();
        using var window = new Form {
            Text = "WaveForge Studio", BackColor = Color.FromArgb(9,15,24),
            ClientSize = new Size(1360,840), MinimumSize = new Size(350,520),
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
            StartPosition = FormStartPosition.CenterScreen
        };
        var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = window.BackColor };
        window.Controls.Add(view);
        window.Shown += async (_,__) => {
            try {
                var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "WaveForgeStudio", "WebView2");
                var environment = await CoreWebView2Environment.CreateAsync(null,dir);
                await view.EnsureCoreWebView2Async(environment);
                var core = view.CoreWebView2;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.IsWebMessageEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.NewWindowRequested += (_,e) => e.Handled = true;
                using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Lab.html");
                using var reader = new StreamReader(stream);
                var ready = new TaskCompletionSource<bool>();
                core.NavigationCompleted += (_,e) => ready.TrySetResult(e.IsSuccess);
                core.NavigateToString(reader.ReadToEnd());
                if(!test) return;
                if(!await ready.Task.WaitAsync(TimeSpan.FromSeconds(15))) throw new Exception("Navigation failed");
                async Task Check(string js) {
                    var value = await core.ExecuteScriptAsync(js);
                    if(value != "true") throw new Exception(js + " returned " + value);
                }
                async Task WaitFor(string condition) {
                    for(int i=0;i<180;i++){
                        if(await core.ExecuteScriptAsync(condition)=="true") return;
                        await Task.Delay(100);
                    }
                    throw new Exception("Timeout: "+condition);
                }
                await WaitFor("window.waveForgeReady === true");
                await Check("document.querySelectorAll('canvas').length===4 && $('plot-iq').width>0");
                await Check("running=false;resetFrame();draw();frame.bits===10752 && frame.errors>=0");
                await Task.Delay(300);
                using (var png = File.Create("WaveForge-preview.png"))
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                await Check("$('next').click(); serial===1");
                await Check("$('again').click(); serial===0");
                await Check("$('eye').click(); eye && !cfg.ofdm");
                await Check("$('reset').click(); cfg.ofdm && !eye");
                await Check("document.querySelector('[data-page=ber]').click();page==='ber'");
                await WaitFor("sweeps.length===17 && !sweeping");
                await Check("document.querySelector('[data-page=ai]').click();page==='ai'");
                await WaitFor("epochs.length===24 && !training");
                await Check("epochs[23].accuracy>.75 && $('matrix').children.length===49");
                await Check("$('lang').click(); en && $('prediction').textContent.length>3");
                await Check("switchPage('lab'); $('lang').click(); !en && !!$('play')");
                await Check("$('export').click(); $('modal').open && !!$('report')");
                await Check("$('close').click(); !$('modal').open");
                window.ClientSize = new Size(390,790);
                await Task.Delay(350);
                await Check("innerWidth<=450 && document.documentElement.scrollWidth<=innerWidth+2");
                await Check("$('configure').click();document.body.classList.contains('drawer')");
                await Check("$('apply').click();!document.body.classList.contains('drawer')");
                await Check("switchPage('ai');document.documentElement.scrollWidth<=innerWidth+2");
                await Check("switchPage('ber');document.documentElement.scrollWidth<=innerWidth+2");
                status=0;
                window.Close();
            } catch(Exception e) {
                status=1;
                if(test) File.WriteAllText("smoke-error.txt",e.ToString());
                else MessageBox.Show("启动失败。请确认已安装 Microsoft Edge WebView2 Runtime。\n"+e.Message,"WaveForge Studio");
                window.Close();
            }
        };
        Application.Run(window);
        return status;
    }
}
