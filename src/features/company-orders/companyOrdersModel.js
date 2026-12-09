const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const STATUS_LABELS = {
  recebido: 'Recebido',
  em_preparo: 'Em preparo',
  pronto: 'Pronto para retirada',
  concluido: 'Concluído',
  aguardando_pagamento: 'Aguardando pagamento',
  vencido: 'Pagamento vencido',
  estornado: 'Pagamento estornado',
  cancelado: 'Cancelado',
}

export function formatCompanyMoney(value, cents = false) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  return currencyFormatter.format(cents ? amount / 100 : amount)
}

export function formatCompanyDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Data indisponível' : dateFormatter.format(date)
}

export function companyStatusLabel(status) {
  const normalized = String(status || '').toLowerCase()
  return STATUS_LABELS[normalized] || normalized.replaceAll('_', ' ') || 'Status indisponível'
}

export function getOrderItems(order) {
  const items = order?.items ?? order?.itens ?? []
  return Array.isArray(items) ? items : []
}

export function getOrderTotal(order) {
  if (order?.totalCents !== undefined) return formatCompanyMoney(order.totalCents, true)
  if (order?.valorTotal !== undefined) return formatCompanyMoney(order.valorTotal)
  if (order?.total !== undefined) return formatCompanyMoney(order.total)
  return '—'
}

export function getOrderDate(order) {
  return formatCompanyDate(order?.createdAt ?? order?.changedAt ?? order?.dataHoraPedido ?? order?.data_hora_pedido)
}

export function getOrderId(order) {
  return order?.orderId ?? order?.idPedido ?? order?.id_pedido ?? order?.id
}

export function getOrderStatus(order) {
  if (order?.paymentStatus === 'pendente') return 'aguardando_pagamento'
  if (order?.paymentStatus === 'estornado') return 'estornado'
  if (order?.paymentStatus === 'vencido') return 'vencido'
  return order?.preparationStatus ?? order?.statusPreparo ?? order?.status_preparo ?? order?.preparation_status ?? 'recebido'
}

export function getItemName(item) {
  return item?.name ?? item?.nomeProduto ?? item?.nome_produto ?? item?.productName ?? 'Produto'
}

export function getItemQuantity(item) {
  const quantity = Number(item?.quantity ?? item?.quantidade)
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0
}

export function getNotificationId(notification) {
  return notification?.notificationId ?? notification?.idNotificacao ?? notification?.id_notificacao ?? notification?.id
}

export function isNotificationRead(notification) {
  return Boolean(notification?.readAt ?? notification?.lidaEm ?? notification?.lida_em ?? notification?.read)
}

export function getNotificationTitle(notification) {
  const type = String(notification?.type ?? notification?.tipo ?? '').toLowerCase()
  if (type === 'pedido_recebido') return 'Novo pedido recebido'
  return notification?.title ?? notification?.titulo ?? 'Atualização de pedido'
}

export function getNotificationMessage(notification) {
  return notification?.message ?? notification?.mensagem ?? 'Há uma atualização na fila de pedidos.'
}

export function getNotificationDate(notification) {
  return formatCompanyDate(notification?.createdAt ?? notification?.dataHora ?? notification?.data_hora ?? notification?.created_at)
}

export function getNextPreparationStatus(status) {
  if (status === 'recebido') return 'em_preparo'
  if (status === 'em_preparo') return 'pronto'
  if (status === 'pronto') return 'concluido'
  return null
}

export function companyQueueErrorMessage(error) {
  if (error?.status === 401) return 'Entre na sua conta de empresa para acessar a fila.'
  if (error?.status === 403) return 'Sua conta não tem acesso a esta fila.'
  if (error?.status === 404) return 'Este pedido ou notificação não está mais disponível.'
  if (error?.status === 409) return 'O pedido mudou de estado. Atualize a fila e tente novamente.'
  return error?.message || 'Não foi possível atualizar a fila agora. Tente novamente.'
}
