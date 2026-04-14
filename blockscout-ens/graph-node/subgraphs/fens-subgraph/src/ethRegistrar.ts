// Import types and APIs from graph-ts
import { BigInt, ByteArray, Bytes, crypto } from '@graphprotocol/graph-ts'

import {
  byteArrayFromHex,
  checkValidLabel,
  concat,
  createEventID,
  tldLabelForRegistrar,
  tldNodeForRegistrar,
  tldLabelForController,
  tldNodeForController,
  uint256ToByteArray,
} from './utils'

// Import event types from the BaseRegistrar ABI
import {
  NameRegistered as NameRegisteredEvent,
  NameRenewed as NameRenewedEvent,
  Transfer as TransferEvent,
} from './types/BaseRegistrar_fen/BaseRegistrar'

import {
  NameRegistered as ControllerNameRegisteredEvent,
  NameRenewed as ControllerNameRenewedEvent,
} from './types/RegistrarController_fen/EthRegistrarController'

// Import entity types generated from the GraphQL schema
import {
  Account,
  Domain,
  NameRegistered,
  NameRenewed,
  NameTransferred,
  Registration,
} from './types/schema'

const GRACE_PERIOD_SECONDS = BigInt.fromI32(7776000) // 90 days

// ── BaseRegistrar handlers ────────────────────────────────────────────────────

export function handleNameRegistered(event: NameRegisteredEvent): void {
  let account = new Account(event.params.owner.toHex())
  account.save()

  // Determine which TLD this registrar belongs to from the emitting address
  let tldNode = byteArrayFromHex(tldNodeForRegistrar(event.address.toHex()))
  let label = uint256ToByteArray(event.params.id)
  let registration = new Registration(label.toHex())

  let domainId = crypto.keccak256(concat(tldNode, label)).toHex()
  let domain = Domain.load(domainId)

  if (domain == null) {
    return
  }

  registration.domain = domain.id
  registration.registrationDate = event.block.timestamp
  registration.expiryDate = event.params.expires
  registration.registrant = account.id

  domain.registrant = account.id
  domain.tokenId = event.params.id
  domain.expiryDate = event.params.expires.plus(GRACE_PERIOD_SECONDS)

  domain.save()
  registration.save()

  let registrationEvent = new NameRegistered(createEventID(event))
  registrationEvent.registration = registration.id
  registrationEvent.blockNumber = event.block.number.toI32()
  registrationEvent.transactionID = event.transaction.hash
  registrationEvent.registrant = account.id
  registrationEvent.expiryDate = event.params.expires
  registrationEvent.save()
}

export function handleNameRenewed(event: NameRenewedEvent): void {
  let tldNode = byteArrayFromHex(tldNodeForRegistrar(event.address.toHex()))

  let label = uint256ToByteArray(event.params.id)
  let registration = Registration.load(label.toHex())
  if (registration == null) {
    return
  }

  let domainId = crypto.keccak256(concat(tldNode, label)).toHex()
  let domain = Domain.load(domainId)
  if (domain == null) {
    return
  }

  registration.expiryDate = event.params.expires
  domain.expiryDate = event.params.expires.plus(GRACE_PERIOD_SECONDS)

  registration.save()
  domain.save()

  let registrationEvent = new NameRenewed(createEventID(event))
  registrationEvent.registration = registration.id
  registrationEvent.blockNumber = event.block.number.toI32()
  registrationEvent.transactionID = event.transaction.hash
  registrationEvent.expiryDate = event.params.expires
  registrationEvent.save()
}

export function handleNameTransferred(event: TransferEvent): void {
  let account = new Account(event.params.to.toHex())
  account.save()

  let tldNode = byteArrayFromHex(tldNodeForRegistrar(event.address.toHex()))

  let label = uint256ToByteArray(event.params.tokenId)
  let registration = Registration.load(label.toHex())
  if (registration == null) return

  let domainId = crypto.keccak256(concat(tldNode, label)).toHex()
  let domain = Domain.load(domainId)
  if (domain == null) {
    return
  }

  registration.registrant = account.id
  domain.registrant = account.id

  domain.save()
  registration.save()

  let transferEvent = new NameTransferred(createEventID(event))
  transferEvent.registration = label.toHex()
  transferEvent.blockNumber = event.block.number.toI32()
  transferEvent.transactionID = event.transaction.hash
  transferEvent.newOwner = account.id
  transferEvent.save()
}

// ── Controller handlers ───────────────────────────────────────────────────────

export function handleNameRegisteredByController(
  event: ControllerNameRegisteredEvent,
): void {
  setNamePreimage(
    event.params.name,
    event.params.label,
    event.params.baseCost.plus(event.params.premium),
    event.address.toHex(),
  )
}

export function handleNameRenewedByController(
  event: ControllerNameRenewedEvent,
): void {
  setNamePreimage(
    event.params.name,
    event.params.label,
    event.params.cost,
    event.address.toHex(),
  )
}

function setNamePreimage(
  name: string,
  label: Bytes,
  cost: BigInt,
  controllerAddress: string,
): void {
  if (!checkValidLabel(name)) {
    return
  }

  let tldNode = byteArrayFromHex(tldNodeForController(controllerAddress))
  let tldLabel = tldLabelForController(controllerAddress)

  let domainId = crypto.keccak256(concat(tldNode, label)).toHex()
  let domain = Domain.load(domainId)
  if (domain == null) {
    return
  }
  if (domain.labelName !== name) {
    domain.labelName = name
    domain.name = name + '.' + tldLabel
    domain.save()
  }

  let registration = Registration.load(label.toHex())
  if (registration == null) return
  registration.labelName = name
  registration.cost = cost
  registration.save()
}
