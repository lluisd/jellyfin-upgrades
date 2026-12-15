import { config } from '../config.js'
import { QBittorrent, TorrentState, TorrentTrackerStatus } from '@ctrl/qbittorrent'

export class QBittorrentApi {
  client = null

  constructor() {
    this.client = new QBittorrent({
      baseUrl: `http://${config.torrentClient.host}:${config.torrentClient.port}`,
      username: config.torrentClient.username,
      password: config.torrentClient.password
    })
  }

  async getTorrent(name, extension) {
    try {
      const apiResponse = await this.client.listTorrents({
        includeTrackers: true
      })

      const torrent = apiResponse.find((torrent) => torrent.name === `${name}${extension}` || torrent.name === name)

      if (torrent) {
        return this._toTorrent(torrent)
      }
    } catch (error) {
      throw new Error(`Error getting torrent ${name}${extension}: ${error}`)
    }
  }

  async getTorrentByHash(hash) {
    try {
      if (!hash) return undefined
      const normalizedHash = hash.toLowerCase()
      const apiResponse = await this.client.listTorrents({
        hashes: normalizedHash,
        includeTrackers: true
      })
      const torrent = apiResponse.find((torrent) => torrent.hash?.toLowerCase() === normalizedHash)
      return torrent ? this._toTorrent(torrent) : undefined
    } catch (error) {
      throw new Error(`Error getting torrent by hash ${hash}: ${error}`)
    }
  }

  _toTorrent(torrent) {
    return {
      id: torrent.hash,
      name: torrent.name,
      secondsSeeding: torrent.seeding_time,
      tracker: this._getSiteName(torrent.tracker),
      //dateCompleted: torrent.completion_on,
      isSeeding:
        torrent.state === TorrentState.ForcedUP ||
        torrent.state === TorrentState.Uploading ||
        torrent.state === TorrentState.StalledUP,
      isCompleted: torrent.progress === 1,
      canRestSeedingOnRestart: true
    }
  }

  _getSiteName(url) {
    try {
      const hostname = new URL(url).hostname
      return hostname.split('.')[0] || ''
    } catch {
      return ''
    }
  }

  _isTrackerError(tracker) {
    const trackerState = tracker?.status
    return trackerState === TorrentTrackerStatus.TrackerError
  }

  async getAllTorrents() {
    try {
      let result = []

      let torrents = await this.client.listTorrents({
        includeTrackers: true
      })
      for (const torrent of torrents) {
        result.push({
          name: torrent.name
        })
      }

      return result
    } catch (error) {
      throw new Error(`Error getting all torrents: ${error}`)
    }
  }

  async getTorrentsWithErrors() {
    try {
      let torrentsWithErrors = []

      let torrents = await this.client.listTorrents({
        includeTrackers: true
      })

      for (const torrent of torrents) {
        const firstTracker = torrent.trackers?.[0]
        const trackerError = this._isTrackerError(firstTracker)

        if (torrent.state === TorrentState.Error || torrent.state === TorrentState.MissingFiles || trackerError) {
          const errorDetails = {
            id: torrent.hash,
            name: torrent.name,
            error: torrent.state === TorrentState.Error ? 2 : 1,
            errorString: trackerError ? (firstTracker?.msg ?? torrent.state) : torrent.state
          }
          torrentsWithErrors.push(errorDetails)
        }
      }

      return torrentsWithErrors
    } catch (error) {
      throw new Error(`Error getting torrents: ${error}`)
    }
  }

  async deleteTorrent(id) {
    try {
      await this.client.removeTorrent(id, true)
    } catch (error) {
      if (!error.message?.includes('Torrent not found')) {
        throw error;
      }
    }
  }
}
