import QRCode from 'qrcode';

export function bankTransfer() {
  const accountNumber = process.env['VIETQR_ACCOUNT_NUMBER']?.trim();
  const accountName = process.env['VIETQR_ACCOUNT_NAME']?.trim();
  if (!accountNumber || !/^\d{1,19}$/.test(accountNumber) || !accountName) return null;
  return { bankName: 'MB Bank', accountNumber, accountName };
}

function field(id: string, value: string) {
  return id + value.length.toString().padStart(2, '0') + value;
}

export function vietQrPng(accountNumber: string, totalVnd: number, orderCode: string) {
  const beneficiary = field('00', '970422') + field('01', accountNumber);
  const service = field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA');
  const payload =
    field('00', '01') +
    field('01', '12') +
    field('38', service) +
    field('53', '704') +
    field('54', String(totalVnd)) +
    field('58', 'VN') +
    field('62', field('08', orderCode)) +
    '6304';

  // CRC-16/CCITT-FALSE covers the payload through the checksum field header.
  let checksum = 0xffff;
  for (const character of payload) {
    checksum ^= character.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) {
      checksum = ((checksum << 1) ^ (checksum & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return QRCode.toBuffer(payload + checksum.toString(16).toUpperCase().padStart(4, '0'), {
    width: 320,
  });
}
