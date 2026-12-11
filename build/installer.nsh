!macro customInstall
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R9

  # Verificar se OpenVPN já está instalado
  StrCpy $R9 "$PROGRAMFILES64\OpenVPN\bin\openvpn.exe"
  IfFileExists "$R9" CheckOpenVPNVersion 0
  StrCpy $R9 "$PROGRAMFILES\OpenVPN\bin\openvpn.exe"
  IfFileExists "$R9" CheckOpenVPNVersion 0

  # OpenVPN não encontrado - extrair MSI embutido no próprio instalador
  # Isso garante que o arquivo faça parte do EXE final do NSIS.
  Goto InstallOpenVPN

  # 0.2.0: OpenVPN existente abaixo de 2.6 (ex.: 2.5.0) é atualizado com o MSI embutido.
  # Antes qualquer versão instalada era mantida, e o 2.5.0 falhava com block-outside-dns.
  CheckOpenVPNVersion:
    ClearErrors
    GetDLLVersion "$R9" $R0 $R1
    IfErrors OpenVPNAlreadyInstalled 0
    IntOp $R2 $R0 >> 16
    IntOp $R2 $R2 & 0xFFFF
    IntOp $R3 $R0 & 0xFFFF
    DetailPrint "OpenVPN existente: $R2.$R3 ($R9)"
    ${If} $R2 > 2
      Goto OpenVPNAlreadyInstalled
    ${EndIf}
    ${If} $R2 = 2
    ${AndIf} $R3 >= 6
      Goto OpenVPNAlreadyInstalled
    ${EndIf}
    DetailPrint "OpenVPN $R2.$R3 desatualizado (minimo 2.6) - atualizando com MSI embutido."
    Goto InstallOpenVPN

  InstallOpenVPN:
    SetOutPath "$TEMP"
    File "/oname=$TEMP\OpenVPN.msi" "${BUILD_RESOURCES_DIR}\OpenVPN-2.7_rc2-I009-amd64.msi"

  # Método das versões 0.1.4/0.1.5: instalar MSI bundled em modo passivo
  # (sem ADDLOCAL), mantendo fluxo totalmente offline.
  ExecWait '"msiexec" /i "$TEMP\OpenVPN.msi" /passive /norestart' $0
  DetailPrint "OpenVPN MSI (metodo legado /passive) retornou codigo: $0"

    ${If} $0 == 0
      Goto CleanupMSI
    ${EndIf}

    ${If} $0 == 1638
      # 1638 = versao mais nova ja instalada
      Goto CleanupMSI
    ${EndIf}

    ${If} $0 == 3010
      DetailPrint "OpenVPN instalado com sucesso (reinicializacao recomendada)."
      Goto CleanupMSI
    ${EndIf}

    ${If} $0 == 1641
      DetailPrint "OpenVPN instalado com sucesso (reinicializacao iniciada/necessaria)."
      Goto CleanupMSI
    ${EndIf}

    IfFileExists "$PROGRAMFILES64\OpenVPN\bin\openvpn.exe" CleanupMSI 0
    IfFileExists "$PROGRAMFILES\OpenVPN\bin\openvpn.exe" CleanupMSI 0

    # Fallback tecnico offline: repetir em modo silencioso sem UI
    ExecWait '"msiexec" /i "$TEMP\OpenVPN.msi" /qn /norestart' $1
    DetailPrint "OpenVPN MSI (tentativa 2 /qn) retornou codigo: $1"

    ${If} $1 == 0
      Goto CleanupMSI
    ${EndIf}

    ${If} $1 == 1638
      Goto CleanupMSI
    ${EndIf}

    ${If} $1 == 3010
      DetailPrint "OpenVPN instalado com sucesso na tentativa 2 (reinicializacao recomendada)."
      Goto CleanupMSI
    ${EndIf}

    ${If} $1 == 1641
      DetailPrint "OpenVPN instalado com sucesso na tentativa 2 (reinicializacao iniciada/necessaria)."
      Goto CleanupMSI
    ${EndIf}

    IfFileExists "$PROGRAMFILES64\OpenVPN\bin\openvpn.exe" CleanupMSI 0
    IfFileExists "$PROGRAMFILES\OpenVPN\bin\openvpn.exe" CleanupMSI 0

    MessageBox MB_OK "Falha na instalacao offline do OpenVPN embutido. Metodo legado (/passive) retornou: $0. Tentativa silenciosa (/qn) retornou: $1."

  CleanupMSI:
    Delete "$TEMP\OpenVPN.msi"
    Goto OpenVPNDone

  OpenVPNAlreadyInstalled:
    DetailPrint "OpenVPN já está instalado — ignorando instalação."

  OpenVPNDone:
  # 0.2.0: usuário sem administrador conecta pelo serviço interativo do OpenVPN
  # (ovpn_admin_group -> BUILTIN\Usuários; detalhes em build/iservice-setup.ps1).
  DetailPrint "Configurando servico interativo do OpenVPN para usuarios sem administrador..."
  InitPluginsDir
  File "/oname=$PLUGINSDIR\iservice-setup.ps1" "${BUILD_RESOURCES_DIR}\iservice-setup.ps1"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\iservice-setup.ps1"'
  Pop $0
  DetailPrint "Configuracao do servico interativo retornou: $0"

  Pop $R9
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend
