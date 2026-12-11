# BluePex VPN 0.2.0: permite que usuários sem administrador conectem pelo serviço interativo
# do OpenVPN (OpenVPNServiceInteractive). O serviço só aceita as opções usadas pelo BluePex VPN
# para membros do grupo em HKLM\SOFTWARE\OpenVPN\ovpn_admin_group; aqui ele passa a ser
# BUILTIN\Usuários (nome resolvido pelo SID S-1-5-32-545, independe do idioma do Windows).
$ErrorActionPreference = 'Stop'
try {
    $group = (New-Object System.Security.Principal.SecurityIdentifier('S-1-5-32-545')).Translate([System.Security.Principal.NTAccount]).Value
    # Registro de 64 bits explícito: o instalador NSIS é 32 bits.
    $key = [Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine', 'Registry64').CreateSubKey('SOFTWARE\OpenVPN')
    $current = $key.GetValue('ovpn_admin_group')
    if ($current -eq $group) {
        Write-Output "ovpn_admin_group ja configurado: $group"
        exit 0
    }
    $key.SetValue('ovpn_admin_group', $group)
    Write-Output "ovpn_admin_group: '$current' -> '$group'"
    $svc = Get-Service OpenVPNServiceInteractive -ErrorAction SilentlyContinue
    if ($svc) {
        # O serviço lê ovpn_admin_group ao iniciar.
        Restart-Service OpenVPNServiceInteractive -Force
        Write-Output ("OpenVPNServiceInteractive: " + (Get-Service OpenVPNServiceInteractive).Status)
    } else {
        Write-Output "OpenVPNServiceInteractive nao encontrado"
    }
    exit 0
} catch {
    Write-Output ("Falha ao configurar o servico interativo: " + $_.Exception.Message)
    exit 1
}
