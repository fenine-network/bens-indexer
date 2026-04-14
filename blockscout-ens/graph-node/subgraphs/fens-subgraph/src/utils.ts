// Import types and APIs from graph-ts
import { BigInt, ByteArray, ethereum, log } from '@graphprotocol/graph-ts'
import { Account, Domain } from './types/schema'

export function createEventID(event: ethereum.Event): string {
  return event.block.number
    .toString()
    .concat('-')
    .concat(event.logIndex.toString())
}

// Root node (namehash of "")
export const ROOT_NODE =
  '0x0000000000000000000000000000000000000000000000000000000000000000'
export const EMPTY_ADDRESS = '0x0000000000000000000000000000000000000000'
export const EMPTY_ADDRESS_BYTEARRAY = new ByteArray(20)

export const ROOT_DOMAIN_NODE =
  '0xdaab518a987b6c9802a58a6e09cf76d84ce8d91b53d1720a72457a0caeb6e763'

export function tldNodeForRegistrar(registrarAddress: string): string {
  return ROOT_DOMAIN_NODE.slice(2)
}

export function tldLabelForRegistrar(registrarAddress: string): string {
  return 'fen'
}

export function tldNodeForController(controllerAddress: string): string {
  return ROOT_DOMAIN_NODE.slice(2)
}

export function tldLabelForController(controllerAddress: string): string {
  return 'fen'
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function concat(a: ByteArray, b: ByteArray): ByteArray {
  let out = new Uint8Array(a.length + b.length)
  for (let i = 0; i < a.length; i++) {
    out[i] = a[i]
  }
  for (let j = 0; j < b.length; j++) {
    out[a.length + j] = b[j]
  }
  return changetype<ByteArray>(out)
}

export function byteArrayFromHex(s: string): ByteArray {
  if (s.length % 2 !== 0) {
    throw new TypeError('Hex string must have an even number of characters')
  }
  let out = new Uint8Array(s.length / 2)
  for (var i = 0; i < s.length; i += 2) {
    out[i / 2] = parseInt(s.substring(i, i + 2), 16) as u32
  }
  return changetype<ByteArray>(out)
}

export function uint256ToByteArray(i: BigInt): ByteArray {
  let hex = i.toHex().slice(2).padStart(64, '0')
  return byteArrayFromHex(hex)
}

export function createOrLoadAccount(address: string): Account {
  let account = Account.load(address)
  if (account == null) {
    account = new Account(address)
    account.save()
  }
  return account
}

export function createOrLoadDomain(node: string): Domain {
  let domain = Domain.load(node)
  if (domain == null) {
    domain = new Domain(node)
    domain.storedOffchain = false
    domain.resolvedWithWildcard = false
    domain.save()
  }
  return domain
}

export function checkValidLabel(name: string | null): boolean {
  if (name == null) {
    return false
  }
  let label = name as string
  for (let i = 0; i < label.length; i++) {
    let c = label.charCodeAt(i)
    if (c === 0) {
      log.warning("Invalid label '{}' contained null byte. Skipping.", [label])
      return false
    } else if (c === 46) {
      log.warning(
        "Invalid label '{}' contained separator char '.'. Skipping.",
        [label],
      )
      return false
    }
  }
  return true
}
