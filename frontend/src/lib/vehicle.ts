/** Registration numbers are stored without spaces: KL07BX4521. */
export function normalizeReg(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** KL07BX4521 → KL 07 BX 4521 · 22BH1234AA → 22 BH 1234 AA */
export function formatReg(input: string): string {
  const reg = normalizeReg(input)
  const bh = reg.match(/^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/)
  if (bh) return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`
  const std = reg.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/)
  if (std) {
    const [, state, district, series, number] = std
    return [state, district?.padStart(2, '0'), series, number].filter(Boolean).join(' ')
  }
  return reg
}

export function isValidReg(input: string) {
  const reg = normalizeReg(input)
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(reg) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(reg)
}

export function vehicleLabel(v: { make: string; model: string }) {
  return [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'
}

/** Popular makes/models in Kerala, used for quick autocomplete. */
export const CAR_MODELS: Record<string, string[]> = {
  'Maruti Suzuki': ['Swift', 'Baleno', 'Wagon R', 'Dzire', 'Ertiga', 'Brezza', 'Alto K10', 'Celerio', 'Ciaz', 'Fronx', 'XL6'],
  Hyundai: ['i20', 'Creta', 'Grand i10 Nios', 'Venue', 'Verna', 'Aura', 'Exter', 'Alcazar'],
  Honda: ['City', 'Amaze', 'Jazz', 'Elevate', 'WR-V'],
  Toyota: ['Innova Crysta', 'Innova Hycross', 'Glanza', 'Etios', 'Fortuner', 'Urban Cruiser Hyryder'],
  Tata: ['Nexon', 'Punch', 'Tiago', 'Altroz', 'Harrier', 'Safari', 'Tigor'],
  Mahindra: ['XUV700', 'XUV 3XO', 'Scorpio-N', 'Thar', 'Bolero', 'XUV300'],
  Kia: ['Seltos', 'Sonet', 'Carens'],
  Renault: ['Kwid', 'Triber', 'Kiger'],
  Volkswagen: ['Polo', 'Virtus', 'Taigun'],
  Skoda: ['Slavia', 'Kushaq', 'Rapid'],
  MG: ['Hector', 'Astor', 'Comet EV', 'ZS EV'],
  Ford: ['EcoSport', 'Figo', 'Aspire'],
  Nissan: ['Magnite', 'Sunny'],
}

export const TWO_WHEELER_MODELS: Record<string, string[]> = {
  Honda: ['Activa 6G', 'Shine', 'Unicorn', 'Dio', 'SP 125'],
  Hero: ['Splendor Plus', 'HF Deluxe', 'Glamour', 'Xpulse 200'],
  TVS: ['Jupiter', 'Apache RTR 160', 'NTorq 125', 'Raider 125'],
  Bajaj: ['Pulsar 150', 'Platina', 'Avenger', 'Dominar 400'],
  'Royal Enfield': ['Classic 350', 'Bullet 350', 'Hunter 350', 'Meteor 350', 'Himalayan'],
  Yamaha: ['FZ-S', 'R15', 'Fascino', 'Ray ZR'],
  Suzuki: ['Access 125', 'Burgman Street', 'Gixxer'],
}
