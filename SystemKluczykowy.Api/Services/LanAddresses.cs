using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

namespace SystemKluczykowy.Api.Services;

// Adresy IPv4 tego komputera w sieci lokalnej (np. 192.168.1.50) – do kodów QR,
// żeby telefon w tej samej sieci Wi-Fi otworzył aplikację, a nie „localhost”.
public static class LanAddresses
{
    public static IReadOnlyList<string> Find()
    {
        var candidates = NetworkInterface.GetAllNetworkInterfaces()
            .Where(nic => nic.OperationalStatus == OperationalStatus.Up
                && nic.NetworkInterfaceType is not (NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel))
            .Select(nic => nic.GetIPProperties())
            .Select(properties => new
            {
                // Karta z bramą domyślną = prawdziwe połączenie z routerem (Wi-Fi / Ethernet).
                // Karty wirtualne (WSL, Hyper-V, Docker) zwykle bramy nie mają.
                HasGateway = properties.GatewayAddresses.Any(gateway =>
                    gateway.Address.AddressFamily == AddressFamily.InterNetwork
                    && !gateway.Address.Equals(IPAddress.Any)),
                Addresses = properties.UnicastAddresses
                    .Select(unicast => unicast.Address)
                    .Where(IsLanIPv4)
                    .Select(address => address.ToString())
                    .ToList(),
            })
            .Where(nic => nic.Addresses.Count > 0)
            .ToList();

        var withGateway = candidates.Where(nic => nic.HasGateway).ToList();
        return (withGateway.Count > 0 ? withGateway : candidates)
            .SelectMany(nic => nic.Addresses)
            .Distinct()
            .ToList();
    }

    private static bool IsLanIPv4(IPAddress address)
    {
        if (address.AddressFamily != AddressFamily.InterNetwork || IPAddress.IsLoopback(address))
        {
            return false;
        }

        var bytes = address.GetAddressBytes();
        // 169.254.x.x – adres awaryjny, gdy karta nie dostała IP z routera.
        return !(bytes[0] == 169 && bytes[1] == 254);
    }
}
