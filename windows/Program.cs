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
        void Log(string message) {
            if(test) File.AppendAllText("smoke-log.txt", DateTime.UtcNow.ToString("HH:mm:ss.fff") + " " + message + Environment.NewLine);
        }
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
                Log("Creating WebView2");
                var options = new CoreWebView2EnvironmentOptions();
                if(test) options.AdditionalBrowserArguments = "--disable-gpu";
                var environment = await CoreWebView2Environment.CreateAsync(null,dir,options);
                await view.EnsureCoreWebView2Async(environment);
                var core = view.CoreWebView2;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.IsWebMessageEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.NewWindowRequested += (_,e) => e.Handled = true;
                using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Lab.html");
                using var reader = new StreamReader(stream);
                Log("Runtime " + environment.BrowserVersionString);
                if(test) {
                    core.NavigationStarting += (_,e) => Log("Navigation started");
                    core.ContentLoading += (_,e) => Log("Content loading");
                    core.DOMContentLoaded += (_,e) => Log("DOM loaded");
                    core.NavigationCompleted += (_,e) => Log("Navigation completed: " + e.WebErrorStatus);
                    core.ProcessFailed += (_,e) => Log("Process failed: " + e.ProcessFailedKind);
                    await core.AddScriptToExecuteOnDocumentCreatedAsync(
                        "window.addEventListener('error', e => window.startupError = e.message+' at '+e.lineno);");
                }
                core.NavigateToString(reader.ReadToEnd());
                if(!test) return;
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
                Log("Checking application readiness");
                for (int i=0; i<200; i++){
                    await Task.Delay(150);
                    var state = await core.ExecuteScriptAsync(
                        "window.startupError || (window.waveForgeReady ? 'ready' : document.readyState)")
                        .WaitAsync(TimeSpan.FromSeconds(35));
                    if (state == "\"ready\"") break;
                    if (i % 10 == 0) Log("Page: " + state);
                    if (i == 199) throw new Exception("App failed to load: "+state);
                }
                Log("Initial frame");
                await Check("document.querySelectorAll('canvas').length===4 && $('plot-iq').width>0");
                await Check("running=false;resetFrame();draw();frame.bits===10752 && frame.errors>=0");
                await Task.Delay(300);
                using (var png = File.Create("WaveForge-preview.png"))
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                await Check("$('next').click(); serial===1");
                await Check("$('again').click(); serial===0");
                await Check("$('eye').click(); eye && !cfg.ofdm");
                await Check("$('reset').click(); cfg.ofdm && !eye");
                Log("Sweep");
                await Check("document.querySelector('[data-page=ber]').click();page==='ber'");
                await WaitFor("sweeps.length===17 && !sweeping");
                await Check("document.querySelector('[data-page=ai]').click();page==='ai'");
                await WaitFor("epochs.length===24 && !training");
                await Check("epochs[23].accuracy>.75 && $('matrix').children.length===49");
                await Check("$('lang').click(); en && $('prediction').textContent.length>3");
                await Check("switchPage('lab'); $('lang').click(); !en && !!$('play')");
                await Check("$('export').click(); $('modal').open && !!$('report')");
                await Check("$('close').click(); !$('modal').open");
                Log("Narrow layout");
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
