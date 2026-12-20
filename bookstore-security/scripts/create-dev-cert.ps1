# Local testing certificate. Run from the project terminal on Windows.
$ErrorActionPreference = 'Stop'
if (-not $env:BOOKSTORE_TLS_PASSPHRASE) {
    throw 'Set BOOKSTORE_TLS_PASSPHRASE in the terminal first (see README).'
}
$folder = Join-Path (Split-Path -Parent $PSScriptRoot) 'certs'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$cert = New-SelfSignedCertificate -DnsName 'localhost' -CertStoreLocation 'Cert:\CurrentUser\My' -Type SSLServerAuthentication -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -KeyExportPolicy Exportable -NotAfter (Get-Date).AddDays(30)
try {
    $password = ConvertTo-SecureString $env:BOOKSTORE_TLS_PASSPHRASE -AsPlainText -Force
    Export-PfxCertificate -Cert $cert -FilePath (Join-Path $folder 'localhost.pfx') -Password $password -CryptoAlgorithmOption AES256_SHA256 | Out-Null
    Write-Host 'Local certificate created in certs/localhost.pfx.'
} finally {
    Remove-Item -LiteralPath ("Cert:\CurrentUser\My\" + $cert.Thumbprint)
}
