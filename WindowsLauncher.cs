using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

internal static class WindowsLauncher
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string directory = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Solisio");
            Directory.CreateDirectory(directory);
            string html = Path.Combine(directory, "solisio.html");
            string temporary = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".tmp");
            try
            {
                using (Stream resource = Assembly.GetExecutingAssembly()
                    .GetManifestResourceStream("solisio.html"))
                using (FileStream output = File.Create(temporary))
                {
                    resource.CopyTo(output);
                }
                try
                {
                    File.Move(temporary, html);
                }
                catch (IOException)
                {
                    if (!File.Exists(html)) throw;
                    File.Replace(temporary, html, null);
                }
            }
            finally
            {
                File.Delete(temporary);
            }
            Process.Start(new ProcessStartInfo(html) { UseShellExecute = true });
        }
        catch (Exception error)
        {
            MessageBox.Show("Não foi possível abrir Solísio.\n" + error.Message, "Solísio",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
