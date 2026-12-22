// Programa inofensivo para os testes de parada: escreve um numero por segundo, por no maximo 1 minuto. "filho" abre uma copia de si mesmo.
using System; using System.Diagnostics; using System.Threading;
static class Lento { static void Main(string[] a) { if (a.Length > 0 && a[0] == "filho") Process.Start(new ProcessStartInfo(Process.GetCurrentProcess().MainModule.FileName, "") { UseShellExecute = false, CreateNoWindow = true }); for (int i = 0; i < 60; i++) { Console.WriteLine("passo " + i + " de um teste inofensivo, sem efeito algum"); Console.Out.Flush(); Thread.Sleep(1000); } } }
