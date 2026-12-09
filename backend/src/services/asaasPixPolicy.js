export const minimumAsaasPixCents = 500;
const minimumAmount = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
  .format(minimumAsaasPixCents / 100).replace('\u00a0', ' ');

export const minimumAsaasPixMessage = `O Pix de teste exige um total mínimo de ${minimumAmount} após descontos.`;
